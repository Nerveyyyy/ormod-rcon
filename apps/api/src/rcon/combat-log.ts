import type { DbClient } from '@ormod/database'
import {
  and,
  eq,
  playerHit,
  playerSession,
  playerSnapshot,
} from '@ormod/database'
import type { FastifyBaseLogger } from 'fastify'

export interface CombatLine {
  ageSeconds: number
  shooter: string
  shooterTruncated: boolean
  bulletType: string
  target: string
  targetTruncated: boolean
  hitLocation: string
  distance: number
  penetration: number
  oldHP: number
  newHP: number
}

const NAME_LIMIT = 16
const NUMBER = /^-?\d+(?:\.\d+)?(?:E[+-]?\d+)?$/i
const INVALID = 'projectile invalid'

const toNumber = (text: string): number | null => {
  const value = text.replace(',', '.')
  return NUMBER.test(value) ? Number(value) : null
}

interface Name {
  name: string
  truncated: boolean
  rest: string
}

// The game pads a name with two tabs under 8 chars and one tab otherwise, and
// cuts one over 16 chars to 16 plus '..', so an empty name is two tabs.
const takeName = (text: string): Name | null => {
  const tab = text.indexOf('\t')
  if (tab === -1) return null
  const raw = text.slice(0, tab)
  if (raw.length > NAME_LIMIT) {
    if (raw.length !== NAME_LIMIT + 2 || !raw.endsWith('..')) return null
    return {
      name: raw.slice(0, NAME_LIMIT),
      truncated: true,
      rest: text.slice(tab + 1),
    }
  }
  const pad = raw.length < 8 ? '\t\t' : '\t'
  if (!text.startsWith(pad, tab)) return null
  return { name: raw, truncated: false, rest: text.slice(tab + pad.length) }
}

export const parseCombatLine = (line: string): CombatLine | null => {
  const text = line.replace(/[\r\n]+$/, '')
  const end = text.indexOf('s\t')
  if (end === -1) return null
  const ageSeconds = toNumber(text.slice(0, end))
  if (ageSeconds === null) return null

  let rest = text.slice(end + 2)
  const names: Name[] = []
  for (let column = 0; column < 4; column++) {
    const taken = takeName(rest)
    if (!taken) return null
    names.push(taken)
    rest = taken.rest
  }
  const [shooter, bulletType, target, hitLocation] = names
  if (!shooter || !bulletType || !target || !hitLocation) return null

  const parts = rest.split(/\t+/)
  const distance = toNumber(parts[0] ?? '')
  if (distance === null) return null

  const common = {
    ageSeconds,
    shooter: shooter.name,
    shooterTruncated: shooter.truncated,
    bulletType: bulletType.name,
    target: target.name,
    targetTruncated: target.truncated,
    hitLocation: hitLocation.name,
    distance,
  }
  if (parts.length === 2 && parts[1] === INVALID) {
    return { ...common, penetration: -1, oldHP: -1, newHP: -1 }
  }
  if (parts.length !== 4) return null
  const [penetration, oldHP, newHP] = parts.slice(1).map(toNumber)
  if (penetration === null || oldHP === null || newHP === null) return null
  if (penetration === undefined || oldHP === undefined || newHP === undefined) {
    return null
  }
  return { ...common, penetration, oldHP, newHP }
}

const AWAITING = 'awaiting event in last 10 seconds'
const SAME_HIT_MS = 3000
const BATCH = 1000

export interface BackfillCounts {
  snapshots: number
  lines: number
  unknown: number
  inserted: number
  updated: number
  alreadyPresent: number
  insertedWithoutSteamIds: number
}

interface Entry {
  at: number
  shooterSteamId: string | null
  targetSteamId: string | null
  id: string | null
  touched: boolean
  dirty: boolean
  hit: CombatLine | null
}

const orNull = (text: string | null): string | null => {
  return text === '' ? null : text
}

// the table stores real columns, so compare at float precision
const hitKey = (
  shooter: string | null,
  target: string | null,
  hitLocation: string | null,
  bulletType: string | null,
  numbers: number[]
): string => {
  return JSON.stringify([
    shooter,
    target,
    hitLocation,
    bulletType,
    ...numbers.map(Math.fround),
  ])
}

const owns = (names: string[], name: string, truncated: boolean): boolean => {
  if (name === '') return false
  return names.some((owned) => {
    return truncated ? owned.startsWith(name) : owned === name
  })
}

// One-off: rebuilds player_hit rows from old combatlog snapshots. Rows it
// makes are marked inferred. A re-run only adds what is missing and never
// deletes, since purged snapshots can no longer rebuild an old hit.
// shortcut: one server's snapshots are held in memory, page them if a server
// has more than a few hundred thousand lines.
export const backfillHits = async (
  db: DbClient,
  log?: Pick<FastifyBaseLogger, 'info'>
): Promise<BackfillCounts> => {
  const counts: BackfillCounts = {
    snapshots: 0,
    lines: 0,
    unknown: 0,
    inserted: 0,
    updated: 0,
    alreadyPresent: 0,
    insertedWithoutSteamIds: 0,
  }
  const servers = await db
    .selectDistinct({ serverId: playerSnapshot.serverId })
    .from(playerSnapshot)
    .where(eq(playerSnapshot.kind, 'combatlog'))

  for (const { serverId } of servers) {
    await db.transaction(async (tx) => {
      const sessions = await tx
        .selectDistinct({
          steamId: playerSession.steamId,
          name: playerSession.name,
        })
        .from(playerSession)
        .where(eq(playerSession.serverId, serverId))
      const names = new Map<string, string[]>()
      for (const { steamId, name } of sessions) {
        if (name === '') continue
        names.set(steamId, [...(names.get(steamId) ?? []), name])
      }

      const index = new Map<string, Entry[]>()
      const created: Entry[] = []
      const existing = await tx
        .select()
        .from(playerHit)
        .where(
          and(eq(playerHit.serverId, serverId), eq(playerHit.inferred, true))
        )
      for (const row of existing) {
        const key = hitKey(
          row.shooter,
          row.target,
          row.hitLocation,
          row.bulletType,
          [row.distance, row.penetration, row.oldHp, row.newHp]
        )
        index.set(key, [
          ...(index.get(key) ?? []),
          {
            at: row.occurredAt.getTime(),
            shooterSteamId: row.shooterSteamId,
            targetSteamId: row.targetSteamId,
            id: row.id,
            touched: false,
            dirty: false,
            hit: null,
          },
        ])
      }

      const snapshots = await tx
        .select({
          steamId: playerSnapshot.steamId,
          data: playerSnapshot.data,
          createdAt: playerSnapshot.createdAt,
        })
        .from(playerSnapshot)
        .where(
          and(
            eq(playerSnapshot.serverId, serverId),
            eq(playerSnapshot.kind, 'combatlog')
          )
        )
        .orderBy(playerSnapshot.createdAt)

      for (const snapshot of snapshots) {
        counts.snapshots++
        const lines = (snapshot.data as { lines?: unknown }).lines
        const owner = names.get(snapshot.steamId) ?? []
        // a line repeated in one snapshot is a second hit, not a copy
        const used = new Set<Entry>()
        for (const line of Array.isArray(lines) ? lines : []) {
          if (typeof line !== 'string') continue
          counts.lines++
          const hit = parseCombatLine(line)
          if (!hit) {
            if (!line.includes(AWAITING)) counts.unknown++
            continue
          }
          const at = snapshot.createdAt.getTime() - hit.ageSeconds * 1000
          const shooterSteamId = owns(owner, hit.shooter, hit.shooterTruncated)
            ? snapshot.steamId
            : null
          const targetSteamId = owns(owner, hit.target, hit.targetTruncated)
            ? snapshot.steamId
            : null
          const key = hitKey(
            orNull(hit.shooter),
            orNull(hit.target),
            orNull(hit.hitLocation),
            orNull(hit.bulletType),
            [hit.distance, hit.penetration, hit.oldHP, hit.newHP]
          )
          const bucket = index.get(key) ?? []
          const match = bucket.find((entry) => {
            return !used.has(entry) && Math.abs(entry.at - at) <= SAME_HIT_MS
          })
          if (!match) {
            const entry: Entry = {
              at,
              shooterSteamId,
              targetSteamId,
              id: null,
              touched: true,
              dirty: true,
              hit,
            }
            index.set(key, [...bucket, entry])
            created.push(entry)
            used.add(entry)
            continue
          }
          used.add(match)
          match.touched = true
          if (match.id === null) match.at = Math.min(match.at, at)
          if (!match.shooterSteamId && shooterSteamId) {
            match.shooterSteamId = shooterSteamId
            match.dirty = true
          }
          if (!match.targetSteamId && targetSteamId) {
            match.targetSteamId = targetSteamId
            match.dirty = true
          }
        }
      }

      for (const bucket of index.values()) {
        for (const entry of bucket) {
          if (entry.id === null || !entry.touched) continue
          if (!entry.dirty) {
            counts.alreadyPresent++
            continue
          }
          counts.updated++
          await tx
            .update(playerHit)
            .set({
              shooterSteamId: entry.shooterSteamId,
              targetSteamId: entry.targetSteamId,
            })
            .where(eq(playerHit.id, entry.id))
        }
      }

      for (let from = 0; from < created.length; from += BATCH) {
        await tx.insert(playerHit).values(
          created.slice(from, from + BATCH).map((entry) => {
            const hit = entry.hit as CombatLine
            return {
              serverId,
              occurredAt: new Date(entry.at),
              shooterSteamId: entry.shooterSteamId,
              shooter: orNull(hit.shooter),
              targetSteamId: entry.targetSteamId,
              target: orNull(hit.target),
              hitLocation: orNull(hit.hitLocation),
              bulletType: orNull(hit.bulletType),
              distance: hit.distance,
              penetration: hit.penetration,
              oldHp: hit.oldHP,
              newHp: hit.newHP,
              inferred: true,
            }
          })
        )
      }
      counts.inserted += created.length
      counts.insertedWithoutSteamIds += created.filter((entry) => {
        return !entry.shooterSteamId && !entry.targetSteamId
      }).length
      log?.info({ serverId, hits: created.length }, 'backfilled hits')
    })
  }
  return counts
}
