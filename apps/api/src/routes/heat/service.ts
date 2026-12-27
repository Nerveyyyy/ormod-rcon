import { promisify } from 'node:util'
import { gunzip } from 'node:zlib'
import { canOnServer, serversWhere } from '@ormod/auth'
import type { DbClient, DbTransaction } from '@ormod/database'
import {
  and,
  desc,
  eq,
  gt,
  gte,
  inArray,
  isNull,
  lte,
  or,
  playerDeath,
  playerPosition,
  playerSession,
  server,
  serverWorld,
  sql,
  worldMap,
} from '@ormod/database'
import { assertServers } from '#lib/assert-server.js'
import { PermissionDenied } from '#lib/errors.js'
import type { Handler } from '#lib/server.js'
import { diedOnSeed } from '#lib/worlds.js'
import type { MapFile } from '#routes/maps/schemas.js'
import type { DeathBy, getHeatSchema, HeatResponse } from './schemas.js'

const unzip = promisify(gunzip)

const HALF = 1_880
const CELL = 20
const COLS = (2 * HALF) / CELL
// a row holds every player on a server, so this many is millions of points
const MAX_ROWS = 30_000
const MAX_GAP_SECONDS = 300
const PLACE_REACH = 60
const MAX_PLACES = 25
const NO_PLOT = -1
// a longest stay is left out from this many seconds, and from this share of
// the player's own seconds on the server
const LONGEST_STAY_SECONDS = 1_800
const LONGEST_STAY_SHARE = 0.15
// one saved row stands for 'every' rows, so past this the time spent by people
// who pass by is far too high
const MAX_EVERY_FOR_STAY = 6

interface Span {
  seed: string | null
  serverIds: string[]
  from: Date
  to: Date
  steamId?: string
  longestStays: boolean
  by?: DeathBy
  // cells that belong to a safe plot
  safeCells: number[]
}

interface Reason {
  cell: number
  by: DeathBy
  what: string
  count: number
}

interface Heat {
  every: number
  total: number
  cells: { cell: number; value: number }[]
  // plot is an index in the map file
  places: {
    plot: number
    value: number
    stay?: number | null
  }[]
  hidden?: { players: number; seconds: number }
  reasons?: Reason[]
}

// for columns x and z in whole metres. The numbers are written out: next to a
// smallint column a parameter is a smallint too, and the sum overflows
const IN_SQUARE = sql.raw(
  `x >= ${-HALF} and x < ${HALF} and z >= ${-HALF} and z < ${HALF}`
)
const CELL_OF = sql.raw(
  `(z + ${HALF}) / ${CELL} * ${COLS} + (x + ${HALF}) / ${CELL}`
)

// the seed most servers are on, and those servers
const findWorld = async (
  db: DbClient,
  organizationId: string,
  serverIds: string[] | null,
  to: Date
): Promise<Pick<Span, 'seed' | 'serverIds'>> => {
  const rows = await db
    .selectDistinctOn([server.id], {
      id: server.id,
      seed: serverWorld.seed,
      wipedAt: serverWorld.wipedAt,
    })
    .from(server)
    .leftJoin(
      serverWorld,
      and(eq(serverWorld.serverId, server.id), lte(serverWorld.wipedAt, to))
    )
    .where(
      and(
        eq(server.organizationId, organizationId),
        serverIds ? inArray(server.id, serverIds) : undefined
      )
    )
    .orderBy(server.id, desc(serverWorld.wipedAt))

  // newest wipe first and a stable sort, so a tie goes to the newest wipe
  rows.sort((a, b) => {
    return Number(b.wipedAt) - Number(a.wipedAt)
  })
  const sizes = new Map<string, number>()
  for (const { seed } of rows) {
    if (seed !== null) sizes.set(seed, (sizes.get(seed) ?? 0) + 1)
  }
  const [largest] = [...sizes].sort(([, a], [, b]) => {
    return b - a
  })
  const seed = largest?.[0] ?? null
  return {
    seed,
    serverIds: rows
      .filter((row) => {
        return row.seed === seed
      })
      .map(({ id }) => {
        return id
      }),
  }
}

const loadPlots = async (
  db: DbClient,
  organizationId: string,
  seed: string | null
): Promise<MapFile['plots']> => {
  if (seed === null) return []
  const [row] = await db
    .select({ data: worldMap.data })
    .from(worldMap)
    .where(
      and(eq(worldMap.organizationId, organizationId), eq(worldMap.seed, seed))
    )
  if (!row) return []
  const unpacked = await unzip(row.data)
  const file = JSON.parse(unpacked.toString('utf8')) as MapFile
  return file.plots
}

// the plot of each cell, the one nearest its middle
const plotPerCell = (plots: MapFile['plots']): number[] => {
  return Array.from({ length: COLS * COLS }, (_, cell) => {
    const x = ((cell % COLS) + 0.5) * CELL - HALF
    const z = (Math.floor(cell / COLS) + 0.5) * CELL - HALF
    let nearest = NO_PLOT
    let reach = PLACE_REACH ** 2
    for (const [index, plot] of plots.entries()) {
      const distance = (plot.x - x) ** 2 + (plot.z - z) ** 2
      if (distance <= reach) {
        nearest = index
        reach = distance
      }
    }
    return nearest
  })
}

// deaths and seconds add up, players don't
const addUp = (
  cells: Heat['cells'],
  plotOf: number[]
): Pick<Heat, 'total' | 'places'> => {
  const places = new Map<number, number>()
  let total = 0
  for (const { cell, value } of cells) {
    total += value
    const plot = plotOf[cell]!
    if (plot !== NO_PLOT) places.set(plot, (places.get(plot) ?? 0) + value)
  }
  return {
    total,
    places: [...places].map(([plot, value]) => {
      return { plot, value }
    }),
  }
}

// a null or empty killer, weapon or steam id counts as nothing
const countDeaths = async (
  tx: DbTransaction,
  { seed, serverIds, from, to, steamId, by }: Span,
  plotOf: number[]
): Promise<Heat> => {
  const rows = await tx.execute<{
    cell: number
    by: DeathBy
    what: string
    value: number
  }>(sql`
    select ${CELL_OF} as cell, by,
      case by
        when 'machine' then split_part(killer, '_', 1)
        when 'player' then coalesce(
          regexp_replace(weapon, '_(low|ref|high)$', ''), cause
        )
        else cause
      end as what,
      count(*)::int as value
    from (
      select floor(x)::int as x, floor(z)::int as z, cause,
        nullif(killer, '') as killer, nullif(weapon, '') as weapon,
        case
          when nullif(killer_steam_id, '') = steam_id or cause = 'Suicide'
            then 'self'
          when nullif(killer_steam_id, '') is not null then 'player'
          when nullif(killer, '') is not null then 'machine'
          else 'world'
        end as by
      from player_death
      where ${and(
        inArray(playerDeath.serverId, serverIds),
        gt(playerDeath.occurredAt, from),
        lte(playerDeath.occurredAt, to),
        steamId ? eq(playerDeath.steamId, steamId) : undefined,
        diedOnSeed(tx, seed)
      )}
    ) as deaths
    where ${IN_SQUARE}
    group by 1, 2, 3
  `)
  const cells = new Map<number, number>()
  for (const row of rows) {
    if (by && row.by !== by) continue
    cells.set(row.cell, (cells.get(row.cell) ?? 0) + row.value)
  }
  const cellList = [...cells].map(([cell, value]) => {
    return { cell, value }
  })
  return {
    every: 1,
    cells: cellList,
    ...addUp(cellList, plotOf),
    reasons: rows.map(({ cell, by, what, value }) => {
      return { cell, by, what, count: value }
    }),
  }
}

// One saved row in `every` per server, as `kept` joined to its arrays. The
// inner query reads the primary key alone, and the world is checked on the
// kept rows, because reading every row to check it takes far longer.
const sampleRows = async (
  tx: DbTransaction,
  { seed, serverIds, from, to, steamId }: Span
) => {
  const inSpan = and(
    inArray(playerPosition.serverId, serverIds),
    gt(playerPosition.recordedAt, from),
    lte(playerPosition.recordedAt, to)
  )
  // For one player only the rows with them, so a player who leaves while others
  // stay on has their own gaps. steam_ids has no index: the rows are looked up
  // in their sessions, and only the ones inside a session are read
  const source = steamId
    ? tx
        .selectDistinct({
          serverId: playerPosition.serverId,
          recordedAt: playerPosition.recordedAt,
        })
        .from(playerSession)
        .innerJoin(
          playerPosition,
          and(
            eq(playerPosition.serverId, playerSession.serverId),
            gte(playerPosition.recordedAt, playerSession.joinedAt),
            or(
              isNull(playerSession.leftAt),
              lte(playerPosition.recordedAt, playerSession.leftAt)
            )
          )
        )
        .where(
          and(
            eq(playerSession.steamId, steamId),
            inSpan,
            sql`${steamId}::bigint = any(${playerPosition.steamIds})`
          )
        )
        .as('player_position')
    : playerPosition
  const [row] = await tx.execute<{ rows: number }>(
    sql`select count(*)::int as rows from ${source} where ${inSpan}`
  )
  const every = Math.max(1, Math.ceil(row!.rows / MAX_ROWS))
  // no row is saved while a server is empty, so the smaller gap is the time a
  // row stands for. Without the offset Postgres works that out again for every
  // player in the row
  const kept = sql`(
    select server_id, recorded_at, every * least(
      extract(epoch from next_at - recorded_at),
      extract(epoch from recorded_at - previous_at),
      ${sql.raw(String(MAX_GAP_SECONDS))}
    )::float8 as seconds
    from (
      select server_id, recorded_at, ${every}::int as every,
        lag(recorded_at) over by_time as previous_at,
        lead(recorded_at) over by_time as next_at,
        row_number() over by_time as n
      from ${source}
      where ${inSpan}
      window by_time as (partition by server_id order by recorded_at)
    ) as numbered
    where n % every = every / 2
    offset 0
  ) as kept
  join player_position using (server_id, recorded_at)
  where world_id is null or world_id in (
    select id from server_world where seed = ${seed}
  )`
  return { every, kept }
}

const addTime = async (
  tx: DbTransaction,
  span: Span,
  plotOf: number[]
): Promise<Heat> => {
  const { every, kept } = await sampleRows(tx, span)
  const { steamId, longestStays, safeCells } = span
  const mine = steamId ? sql`and steam_id = ${steamId}::bigint` : sql``
  if (longestStays) {
    // the ids are only unnested to pick one player
    const ids = steamId ? sql`unnest(steam_ids) as steam_id,` : sql``
    const cells = await tx.execute<{ cell: number; value: number }>(sql`
      select ${CELL_OF} as cell, round(sum(seconds)) as value
      from (
        select seconds, ${ids} unnest(x) as x, unnest(z) as z
        from ${kept}
      ) as spots
      where ${IN_SQUARE} ${mine}
      group by 1
    `)
    return { every, cells, ...addUp(cells, plotOf) }
  }
  // the busiest square of a player on a server and the 3 x 3 around it. Cell
  // and row are compared apart, so the edge of the map does not wrap
  const near = (a: string, b: string) => {
    return sql.raw(
      `abs(${a}.cell % ${COLS} - ${b}.cell % ${COLS}) <= 1 and abs(${a}.cell / ${COLS} - ${b}.cell / ${COLS}) <= 1`
    )
  }
  // the planner takes the points for a handful and picks a nested loop, which
  // reads them again for every row. One player has no such pile, and needs
  // the nested loop to find their rows
  if (!steamId) await tx.execute(sql`set local enable_nestloop = off`)
  const rows = await tx.execute<{
    cell: number | null
    value: number | null
    players: number | null
  }>(sql`
    with points as materialized (
      select server_id, steam_id, ${CELL_OF} as cell, sum(seconds) as seconds
      from (
        select server_id, seconds, unnest(steam_ids) as steam_id,
          unnest(x) as x, unnest(z) as z
        from ${kept}
      ) as spots
      where ${IN_SQUARE} ${mine}
      group by 1, 2, 3
    ),
    totals as (
      select server_id, steam_id, sum(seconds) as seconds
      from points group by 1, 2
    ),
    peak as (
      select distinct on (server_id, steam_id) server_id, steam_id, cell
      from points
      order by server_id, steam_id, seconds desc, cell
    ),
    left_out as (
      select peak.server_id, peak.steam_id, peak.cell,
        sum(around.seconds) as seconds
      from peak
      join totals using (server_id, steam_id)
      join points as around using (server_id, steam_id)
      where ${near('around', 'peak')}
        and peak.cell <> all(${`{${safeCells}}`}::int[])
      group by peak.server_id, peak.steam_id, peak.cell, totals.seconds
      having sum(around.seconds) >= ${LONGEST_STAY_SECONDS}
        and sum(around.seconds) >= ${LONGEST_STAY_SHARE} * totals.seconds
    )
    select points.cell, round(sum(points.seconds)) as value, null::int as players
    from points
    left join left_out on left_out.server_id = points.server_id
      and left_out.steam_id = points.steam_id
      and ${near('points', 'left_out')}
    where left_out.cell is null
    group by points.cell
    union all
    select null, round(coalesce(sum(seconds), 0)),
      count(distinct steam_id)::int
    from left_out
  `)
  const heat: Heat = {
    every,
    total: 0,
    cells: [],
    places: [],
    hidden: { players: 0, seconds: 0 },
  }
  for (const { cell, value, players } of rows) {
    if (cell !== null) heat.cells.push({ cell, value: value! })
    else heat.hidden = { players: players!, seconds: value! }
  }
  return { ...heat, ...addUp(heat.cells, plotOf) }
}

const countVisitors = async (
  tx: DbTransaction,
  span: Span,
  plotOf: number[]
): Promise<Heat> => {
  const { every, kept } = await sampleRows(tx, span)
  const mine = span.steamId
    ? sql`and steam_id = ${span.steamId}::bigint`
    : sql``
  const rows = await tx.execute<{
    cell: number | null
    plot: number | null
    value: number
    stay: number | null
  }>(sql`
    with seen as materialized (
      select steam_id, ${CELL_OF} as cell, sum(seconds) as seconds
      from (
        select seconds, unnest(steam_ids) as steam_id, unnest(x) as x,
          unnest(z) as z
        from ${kept}
      ) as spots
      where ${IN_SQUARE} ${mine}
      group by steam_id, cell
    )
    select cell, null::int as plot, count(*)::int as value, null::float8 as stay
    from seen group by cell
    union all
    select null, plot, count(*)::int,
      percentile_cont(0.5) within group (order by seconds)
    from (
      select steam_id, (${`{${plotOf}}`}::int[])[cell + 1] as plot,
        sum(seconds) as seconds
      from seen group by 1, 2
    ) as at_plot
    where plot <> ${NO_PLOT} group by plot
    union all
    select null, null, count(distinct steam_id)::int, null from seen
  `)
  const heat: Heat = { every, total: 0, cells: [], places: [] }
  for (const { cell, plot, value, stay } of rows) {
    if (cell !== null) heat.cells.push({ cell, value })
    else if (plot !== null) {
      heat.places.push({
        plot,
        value,
        stay: every > MAX_EVERY_FOR_STAY ? null : Math.round(stay!),
      })
    } else heat.total = value
  }
  return heat
}

const COUNTERS = {
  deaths: countDeaths,
  visitors: countVisitors,
  time: addTime,
}

export const getHeat: Handler<typeof getHeatSchema> = async (
  request,
  reply
) => {
  const { db } = request.server
  const { organizationId, grants } = request.member
  const {
    kind,
    serverIds: asked,
    from,
    to,
    steamId,
    longestStays,
    by,
  } = request.query
  // the permission check of the route only knows a server in the path
  if (asked) {
    for (const id of asked) {
      if (!canOnServer(grants, { server: ['read'] }, id)) {
        throw new PermissionDenied()
      }
    }
    await assertServers(db, organizationId, asked)
  }
  const { seed, serverIds } = await findWorld(
    db,
    organizationId,
    asked ?? serversWhere(grants, { server: ['read'] }),
    new Date(to)
  )
  const plots = await loadPlots(db, organizationId, seed)
  const plotOf = plotPerCell(plots)
  const safeCells = plotOf.flatMap((plot, cell) => {
    return plots[plot]?.safe ? [cell] : []
  })
  const span: Span = {
    seed,
    serverIds,
    from: new Date(from),
    to: new Date(to),
    steamId,
    longestStays,
    by,
    safeCells,
  }

  const heat = await db.transaction(async (tx) => {
    // a query someone walked away from must not pile up
    await tx.execute(sql`set local statement_timeout = '55s'`)
    return COUNTERS[kind](tx, span, plotOf)
  })

  const response: HeatResponse = {
    seed,
    servers: serverIds.length,
    every: heat.every,
    cell: CELL,
    cols: COLS,
    cells: heat.cells.map(({ cell }) => {
      return cell
    }),
    values: heat.cells.map(({ value }) => {
      return value
    }),
    total: heat.total,
    hidden: heat.hidden ?? null,
    reasons: heat.reasons ?? [],
    places: heat.places
      .sort((a, b) => {
        return b.value - a.value
      })
      .slice(0, MAX_PLACES)
      .map(({ plot, value, stay }) => {
        const { x, z } = plots[plot]!
        return { x, z, value, stay: stay ?? null }
      }),
  }
  // set only now, so an error answer is not cached
  reply.header('cache-control', 'private, max-age=300').header('vary', 'cookie')
  return response
}
