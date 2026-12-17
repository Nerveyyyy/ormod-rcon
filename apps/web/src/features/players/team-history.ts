import type { PlayerTeam } from './queries'

export type TeamMember = PlayerTeam['members'][number]

interface PastTeam {
  team: PlayerTeam
  // everyone but the player, each once
  mates: { steamId: string; name: string }[]
  // the team ended with no one left, the player did not leave it
  disbanded: boolean
}

export interface TeamHistory {
  // the team the player is in now
  current?: PlayerTeam
  here: TeamMember[]
  left: TeamMember[]
  past: PastTeam[]
}

// items come newest first, one per time the player was in a team
export const teamHistory = (
  items: PlayerTeam[],
  steamId: string
): TeamHistory => {
  const current = items.find((team) => {
    return team.leftAt === null
  })
  const past = items
    .filter((team) => {
      return team.leftAt !== null
    })
    .map((team) => {
      const mates = new Map<string, string>()
      for (const member of team.members) {
        if (member.steamId !== steamId && !mates.has(member.steamId)) {
          mates.set(member.steamId, member.name)
        }
      }
      return {
        team,
        mates: [...mates].map(([id, name]) => {
          return { steamId: id, name }
        }),
        disbanded:
          team.disbandedAt !== null && team.disbandedAt === team.leftAt,
      }
    })
  return {
    current,
    here:
      current?.members.filter((member) => {
        return member.leftAt === null
      }) ?? [],
    left:
      current?.members.filter((member) => {
        return member.leftAt !== null && member.steamId !== steamId
      }) ?? [],
    past,
  }
}
