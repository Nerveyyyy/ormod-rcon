import type { PlayerHit } from './queries'

export type Hit = PlayerHit

export type HitResult =
  | 'hit'
  | 'kill'
  | 'broken'
  | 'already_down'
  | 'unconfirmed'

const GAP_MS = 60_000
const ROBOT = /^(hunter|spider|skuttler|walker|turret)(_|$)/
// a robot's part and a building, the HP is the part's, not the robot's
const NO_BODY = new Set(['plate', 'main'])

export const hitTime = (hit: Hit): number => {
  return Date.parse(hit.occurredAt)
}

const isRobot = (name: string): boolean => {
  return ROBOT.test(name)
}

// a building and a robot have no body parts
const hitsPerson = (hit: Hit): boolean => {
  if (hit.targetSteamId !== null) return true
  return !NO_BODY.has(hit.hitLocation ?? '') && !isRobot(hit.target ?? '')
}

export const hitResult = (hit: Hit): HitResult => {
  if (hit.oldHp === -1 && hit.newHp === -1) return 'unconfirmed'
  if (hit.oldHp <= 0) return 'already_down'
  if (hit.newHp > 0) return 'hit'
  return hitsPerson(hit) ? 'kill' : 'broken'
}

export const damageOf = (hit: Hit): number => {
  if (hitResult(hit) === 'unconfirmed') return 0
  return Math.max(0, Math.max(0, hit.oldHp) - Math.max(0, hit.newHp))
}

export type HitFilter = 'all' | 'players' | 'dealt' | 'taken'

const againstPlayer = (hit: Hit): boolean => {
  const shooter = hit.shooter ?? ''
  return (
    hitsPerson(hit) &&
    (hit.shooterSteamId !== null || (shooter !== '' && !isRobot(shooter)))
  )
}

export const filterHits = (
  hits: Hit[],
  filter: HitFilter,
  steamId: string
): Hit[] => {
  return hits.filter((hit) => {
    if (filter === 'players') return againstPlayer(hit)
    if (filter === 'dealt') return hit.shooterSteamId === steamId
    if (filter === 'taken') return hit.targetSteamId === steamId
    return true
  })
}

interface Opponent {
  name: string
  steamId: string | null
  person: boolean
}

export interface Fight {
  hits: Hit[]
  from: number
  to: number
  opponents: Opponent[]
  dealt: number
  taken: number
  kills: number
  died: boolean
}

// hits come newest first, and so do the fights
export const groupFights = (hits: Hit[], steamId: string): Fight[] => {
  const fights: Fight[] = []
  for (const hit of hits) {
    const at = hitTime(hit)
    let fight = fights.at(-1)
    if (!fight || fight.from - at > GAP_MS) {
      fight = {
        hits: [],
        from: at,
        to: at,
        opponents: [],
        dealt: 0,
        taken: 0,
        kills: 0,
        died: false,
      }
      fights.push(fight)
    }
    fight.hits.push(hit)
    fight.from = at
    const hurt = hit.targetSteamId === steamId
    const name = (hurt ? hit.shooter : hit.target) ?? ''
    const otherId = hurt ? hit.shooterSteamId : hit.targetSteamId
    const known = fight.opponents.some((opponent) => {
      return opponent.name === name && opponent.steamId === otherId
    })
    if (name && !known && otherId !== steamId) {
      fight.opponents.push({
        name,
        steamId: otherId,
        person: hurt ? !isRobot(name) : hitsPerson(hit),
      })
    }
    const killed = hitResult(hit) === 'kill'
    if (hurt) {
      fight.taken += damageOf(hit)
      fight.died ||= killed
    } else {
      fight.dealt += damageOf(hit)
      if (killed) fight.kills += 1
    }
  }
  return fights
}
