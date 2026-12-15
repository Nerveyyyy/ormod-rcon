import type { Snapshots } from './queries'
import type { SnapshotEntry } from './snapshot-entries'

type PartyData = Snapshots['party']['data']
type Member = PartyData['parties'][number]['members'][number]

export interface PartyMate extends Member {
  // the first snapshot of the latest unbroken run with them in the party
  since: string
  // the first snapshot without them, null while they are in it
  until: string | null
}

const membersOf = (data: PartyData): Member[] => {
  return data.parties.flatMap((party) => {
    return party.members
  })
}

// The api keeps a party snapshot only when the party changed, so the next one
// up marks when a member was gone. Entries come newest first.
export const partyHistory = (
  entries: Pick<SnapshotEntry<PartyData>, 'since' | 'data'>[]
): PartyMate[] => {
  const mates = new Map<string, PartyMate>()
  const ended = new Set<string>()
  entries.forEach((entry, index) => {
    const members = membersOf(entry.data)
    for (const member of members) {
      if (ended.has(member.steamId)) continue
      const known = mates.get(member.steamId)
      if (known) known.since = entry.since
      else {
        mates.set(member.steamId, {
          ...member,
          since: entry.since,
          until: entries[index - 1]?.since ?? null,
        })
      }
    }
    for (const steamId of mates.keys()) {
      const here = members.some((member) => {
        return member.steamId === steamId
      })
      if (!here) ended.add(steamId)
    }
  })
  return [...mates.values()]
}
