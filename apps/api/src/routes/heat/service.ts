import { promisify } from 'node:util'
import { gunzip } from 'node:zlib'
import { canOnServer, serversWhere } from '@ormod/auth'
import type { DbClient, DbTransaction } from '@ormod/database'
import {
  and,
  count,
  desc,
  eq,
  gt,
  inArray,
  lte,
  playerDeath,
  playerPosition,
  server,
  serverWorld,
  sql,
  worldMap,
} from '@ormod/database'
import { assertServer } from '#lib/assert-server.js'
import { PermissionDenied } from '#lib/errors.js'
import type { Handler } from '#lib/server.js'
import { diedOnSeed } from '#lib/worlds.js'
import type { MapFile } from '#routes/maps/schemas.js'
import type { getHeatSchema, HeatResponse } from './schemas.js'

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

interface Span {
  seed: string | null
  serverIds: string[]
  from: Date
  to: Date
}

interface Heat {
  every: number
  total: number
  cells: { cell: number; value: number }[]
  // plot is an index in the map file
  places: { plot: number; value: number }[]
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
  serverIds: string[] | null
): Promise<Pick<Span, 'seed' | 'serverIds'>> => {
  const rows = await db
    .selectDistinctOn([server.id], {
      id: server.id,
      seed: serverWorld.seed,
      wipedAt: serverWorld.wipedAt,
    })
    .from(server)
    .leftJoin(serverWorld, eq(serverWorld.serverId, server.id))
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

const countDeaths = async (
  tx: DbTransaction,
  { seed, serverIds, from, to }: Span,
  plotOf: number[]
): Promise<Heat> => {
  const spots = tx
    .select({
      x: sql`floor(${playerDeath.x})::int`.as('x'),
      z: sql`floor(${playerDeath.z})::int`.as('z'),
    })
    .from(playerDeath)
    .where(
      and(
        inArray(playerDeath.serverId, serverIds),
        gt(playerDeath.occurredAt, from),
        lte(playerDeath.occurredAt, to),
        diedOnSeed(tx, seed)
      )
    )
    .as('spots')
  const cells = await tx
    .select({ cell: sql<number>`${CELL_OF}`, value: count() })
    .from(spots)
    .where(IN_SQUARE)
    .groupBy(sql`1`)
  return { every: 1, cells, ...addUp(cells, plotOf) }
}

// One saved row in `every` per server, as `kept` joined to its arrays. The
// inner query reads the primary key alone, and the world is checked on the
// kept rows, because reading every row to check it takes far longer.
const sampleRows = async (
  tx: DbTransaction,
  { seed, serverIds, from, to }: Span
) => {
  const inSpan = and(
    inArray(playerPosition.serverId, serverIds),
    gt(playerPosition.recordedAt, from),
    lte(playerPosition.recordedAt, to)
  )
  const [row] = await tx
    .select({ rows: count() })
    .from(playerPosition)
    .where(inSpan)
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
      from player_position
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
  const cells = await tx.execute<{ cell: number; value: number }>(sql`
    select ${CELL_OF} as cell, round(sum(seconds)) as value
    from (select seconds, unnest(x) as x, unnest(z) as z from ${kept}) as spots
    where ${IN_SQUARE}
    group by 1
  `)
  return { every, cells, ...addUp(cells, plotOf) }
}

const countVisitors = async (
  tx: DbTransaction,
  span: Span,
  plotOf: number[]
): Promise<Heat> => {
  const { every, kept } = await sampleRows(tx, span)
  const rows = await tx.execute<{
    cell: number | null
    plot: number | null
    value: number
  }>(sql`
    with seen as materialized (
      select distinct steam_id, ${CELL_OF} as cell
      from (
        select unnest(steam_ids) as steam_id, unnest(x) as x, unnest(z) as z
        from ${kept}
      ) as spots
      where ${IN_SQUARE}
    )
    select cell, null::int as plot, count(*)::int as value
    from seen group by cell
    union all
    select null, plot, count(*)::int
    from (
      select distinct steam_id, (${`{${plotOf}}`}::int[])[cell + 1] as plot
      from seen
    ) as at_plot
    where plot <> ${NO_PLOT} group by plot
    union all
    select null, null, count(*)::int
    from (select distinct steam_id from seen) as players
  `)
  const heat: Heat = { every, total: 0, cells: [], places: [] }
  for (const { cell, plot, value } of rows) {
    if (cell !== null) heat.cells.push({ cell, value })
    else if (plot !== null) heat.places.push({ plot, value })
    else heat.total = value
  }
  return heat
}

const COUNTERS = {
  deaths: countDeaths,
  visitors: countVisitors,
  time: addTime,
}

export const getHeat: Handler<typeof getHeatSchema> = async (request) => {
  const { db } = request.server
  const { organizationId, grants } = request.member
  const { kind, serverId, from, to } = request.query
  // the permission check of the route only knows a server in the path
  if (serverId) {
    if (!canOnServer(grants, { server: ['read'] }, serverId)) {
      throw new PermissionDenied()
    }
    await assertServer(db, organizationId, serverId)
  }
  const { seed, serverIds } = await findWorld(
    db,
    organizationId,
    serverId ? [serverId] : serversWhere(grants, { server: ['read'] })
  )
  const plots = await loadPlots(db, organizationId, seed)
  const plotOf = plotPerCell(plots)
  const span = { seed, serverIds, from: new Date(from), to: new Date(to) }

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
    places: heat.places
      .sort((a, b) => {
        return b.value - a.value
      })
      .slice(0, MAX_PLACES)
      .map(({ plot, value }) => {
        const { x, z } = plots[plot]!
        return { x, z, value }
      }),
  }
  return response
}
