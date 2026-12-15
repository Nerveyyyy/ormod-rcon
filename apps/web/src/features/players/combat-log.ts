export interface Hit {
  // ms since the epoch
  at: number
  attacker: string
  weapon: string
  target: string
  part: string
  distance: number
  penetration: number
  before: number
  after: number
}

export type HitResult =
  | 'hit'
  | 'kill'
  | 'broken'
  | 'already_down'
  | 'unconfirmed'

const NAME_LIMIT = 16
const GAP_MS = 60_000
// ages are rounded down to a tenth and the read takes a moment
const OVERLAP_MS = 1_000
const ROBOT = /^(hunter|spider|skuttler|walker|turret)(_|$)/
// a robot's part and a building, the HP is the part's, not the robot's
const NO_BODY = new Set(['plate', 'main'])

// The game pads each name with one or two tabs by its length, so an empty name
// is two tabs and a plain split would drop the column.
const takeName = (text: string): [string, string] | null => {
  const tab = text.indexOf('\t')
  if (tab === -1) return null
  const name = text.slice(0, tab)
  return [name, text.slice(tab + (name.length < 8 ? 2 : 1))]
}

export const parseHit = (line: string, takenAt: number): Hit | null => {
  const age = /^(\d+(?:\.\d+)?)s\t/.exec(line)
  if (!age) return null
  let rest = line.slice(age[0].length)
  const names: string[] = []
  for (let column = 0; column < 4; column++) {
    const taken = takeName(rest)
    if (!taken) return null
    names.push(taken[0])
    rest = taken[1]
  }
  const numbers = rest.split(/\t+/).map(Number)
  const [distance, penetration, before, after] = numbers
  const [attacker = '', weapon = '', target = '', part = ''] = names
  if (
    distance === undefined ||
    penetration === undefined ||
    before === undefined ||
    after === undefined ||
    numbers.some(Number.isNaN)
  ) {
    return null
  }
  return {
    at: takenAt - Number(age[1]) * 1000,
    attacker,
    weapon,
    target,
    part,
    distance,
    penetration,
    before,
    after,
  }
}

interface LogEntry {
  takenAt: string
  data: { lines: string[] }
}

export interface CombatHistory {
  // newest first
  hits: Hit[]
  // lines in a format this parser does not know, shown as they are
  unknown: string[]
}

// Each snapshot holds the whole log since the server started, so an older one
// adds hits only from before a restart. Entries come newest first.
export const mergeCombatLogs = (entries: LogEntry[]): CombatHistory => {
  const hits: Hit[] = []
  let unknown: string[] = []
  let earliest = Number.POSITIVE_INFINITY
  entries.forEach((entry, index) => {
    const takenAt = new Date(entry.takenAt).getTime()
    const older: Hit[] = []
    const failed: string[] = []
    for (const line of entry.data.lines) {
      const hit = parseHit(line, takenAt)
      if (!hit) failed.push(line)
      else if (hit.at < earliest - OVERLAP_MS) older.push(hit)
    }
    if (index === 0) unknown = failed
    for (const hit of older) {
      hits.push(hit)
      earliest = Math.min(earliest, hit.at)
    }
  })
  hits.sort((a, b) => {
    return b.at - a.at
  })
  return { hits, unknown }
}

export const isRobot = (name: string): boolean => {
  return ROBOT.test(name)
}

// a building and a robot have no body parts
const hitsPerson = (hit: Hit): boolean => {
  return !NO_BODY.has(hit.part) && !isRobot(hit.target)
}

export const hitResult = (hit: Hit): HitResult => {
  if (hit.before === -1 && hit.after === -1) return 'unconfirmed'
  if (hit.before <= 0) return 'already_down'
  if (hit.after > 0) return 'hit'
  return hitsPerson(hit) ? 'kill' : 'broken'
}

export const damageOf = (hit: Hit): number => {
  if (hitResult(hit) === 'unconfirmed') return 0
  return Math.max(0, Math.max(0, hit.before) - Math.max(0, hit.after))
}

// the game cuts a long name to 16 characters and two dots
export const fullName = (name: string): string => {
  return name.length > NAME_LIMIT ? name.slice(0, NAME_LIMIT) : name
}

export const isSelf = (name: string, names: string[]): boolean => {
  return names.some((own) => {
    return fullName(own) === fullName(name)
  })
}

export type HitFilter = 'all' | 'players' | 'dealt' | 'taken'

const againstPlayer = (hit: Hit): boolean => {
  return hitsPerson(hit) && hit.attacker !== '' && !isRobot(hit.attacker)
}

export const filterHits = (
  hits: Hit[],
  filter: HitFilter,
  names: string[]
): Hit[] => {
  return hits.filter((hit) => {
    if (filter === 'players') return againstPlayer(hit)
    if (filter === 'dealt') return isSelf(hit.attacker, names)
    if (filter === 'taken') return isSelf(hit.target, names)
    return true
  })
}

interface Opponent {
  name: string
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
export const groupFights = (hits: Hit[], names: string[]): Fight[] => {
  const fights: Fight[] = []
  for (const hit of hits) {
    let fight = fights.at(-1)
    if (!fight || fight.from - hit.at > GAP_MS) {
      fight = {
        hits: [],
        from: hit.at,
        to: hit.at,
        opponents: [],
        dealt: 0,
        taken: 0,
        kills: 0,
        died: false,
      }
      fights.push(fight)
    }
    fight.hits.push(hit)
    fight.from = hit.at
    const hurt = isSelf(hit.target, names)
    const other = hurt ? hit.attacker : hit.target
    const known = fight.opponents.some((opponent) => {
      return opponent.name === other
    })
    if (other && !known && !isSelf(other, names)) {
      fight.opponents.push({
        name: other,
        person: hurt ? !isRobot(other) : hitsPerson(hit),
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
