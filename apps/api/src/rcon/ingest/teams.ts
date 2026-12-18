import type { DbTransaction } from '@ormod/database'
import {
  and,
  eq,
  inArray,
  isNull,
  lte,
  ne,
  or,
  playerTeam,
  playerTeamMember,
} from '@ormod/database'
import type { RconContext } from '../manager.js'
import type { EventHandlers, IngestDeps } from './types.js'

interface NewMember {
  steamId: string
  name?: string
  inferred: boolean
}

const openTeamOf = (
  tx: DbTransaction,
  serverId: string,
  leaderSteamId: string
) => {
  return tx
    .select({ id: playerTeam.id })
    .from(playerTeam)
    .where(
      and(
        eq(playerTeam.serverId, serverId),
        eq(playerTeam.leaderSteamId, leaderSteamId),
        isNull(playerTeam.disbandedAt)
      )
    )
}

// null when the event id already opened a team that is now closed
const getOrOpenTeam = async (
  tx: DbTransaction,
  serverId: string,
  leaderSteamId: string,
  at: Date,
  eventId: string | null
): Promise<{ id: string; opened: boolean } | null> => {
  const [open] = await openTeamOf(tx, serverId, leaderSteamId)
  if (open) return { id: open.id, opened: false }
  const [created] = await tx
    .insert(playerTeam)
    .values({
      serverId,
      eventId,
      leaderSteamId,
      createdAt: at,
      inferred: eventId === null,
    })
    .onConflictDoNothing()
    .returning({ id: playerTeam.id })
  return created ? { id: created.id, opened: true } : null
}

const addMembers = async (
  tx: DbTransaction,
  teamId: string,
  at: Date,
  members: NewMember[]
) => {
  await tx
    .insert(playerTeamMember)
    .values(
      members.map((member) => {
        return {
          teamId,
          steamId: member.steamId,
          name: member.name,
          joinedAt: at,
          inferred: member.inferred,
        }
      })
    )
    .onConflictDoNothing()
}

// the game sends the radio frequency of the event's player, empty when
// offline, and an older build sends none
const setFrequency = async (
  tx: DbTransaction,
  teamId: string,
  steamId: string,
  frequency: string
) => {
  if (!frequency) return
  await tx
    .update(playerTeamMember)
    .set({ frequency })
    .where(
      and(
        eq(playerTeamMember.teamId, teamId),
        eq(playerTeamMember.steamId, steamId),
        isNull(playerTeamMember.leftAt)
      )
    )
}

const closeTeams = async (
  tx: DbTransaction,
  teamIds: string[],
  at: Date,
  inferred: boolean
) => {
  if (teamIds.length === 0) return
  const mark = inferred ? { inferred: true } : {}
  await tx
    .update(playerTeamMember)
    .set({ leftAt: at, ...mark })
    .where(
      and(
        inArray(playerTeamMember.teamId, teamIds),
        isNull(playerTeamMember.leftAt)
      )
    )
  await tx
    .update(playerTeam)
    .set({ disbandedAt: at, ...mark })
    .where(inArray(playerTeam.id, teamIds))
}

export const teamHandlers = ({
  db,
}: Pick<IngestDeps, 'db'>): Pick<
  EventHandlers,
  'team.create' | 'team.join' | 'team.leave'
> & { reconcile: (ctx: RconContext) => Promise<void> } => {
  return {
    'team.create': async (ctx, event, at, id) => {
      const { leaderSteamId } = event
      await db.transaction(async (tx) => {
        // its disband was missed
        const stale = await tx
          .select({ id: playerTeam.id })
          .from(playerTeam)
          .where(
            and(
              eq(playerTeam.serverId, ctx.serverId),
              eq(playerTeam.leaderSteamId, leaderSteamId),
              isNull(playerTeam.disbandedAt),
              or(isNull(playerTeam.eventId), ne(playerTeam.eventId, id)),
              lte(playerTeam.createdAt, at)
            )
          )
        await closeTeams(
          tx,
          stale.map((team) => {
            return team.id
          }),
          at,
          true
        )
        const team = await getOrOpenTeam(
          tx,
          ctx.serverId,
          leaderSteamId,
          at,
          id
        )
        if (!team) return
        await addMembers(tx, team.id, at, [
          { steamId: leaderSteamId, inferred: false },
        ])
        await setFrequency(tx, team.id, leaderSteamId, event.frequency)
      })
    },

    'team.join': async (ctx, event, at) => {
      const { leaderSteamId, steamId } = event
      await db.transaction(async (tx) => {
        const team = await getOrOpenTeam(
          tx,
          ctx.serverId,
          leaderSteamId,
          at,
          null
        )
        if (!team) return
        await addMembers(tx, team.id, at, [
          { steamId: leaderSteamId, inferred: team.opened },
          { steamId, inferred: false },
        ])
        await setFrequency(tx, team.id, steamId, event.frequency)
      })
    },

    'team.leave': async (ctx, event, at) => {
      const { leaderSteamId, steamId } = event
      await db.transaction(async (tx) => {
        const [team] = await openTeamOf(tx, ctx.serverId, leaderSteamId)
        if (!team) return
        await setFrequency(tx, team.id, steamId, event.frequency)
        if (steamId === leaderSteamId) {
          await closeTeams(tx, [team.id], at, false)
          return
        }
        await tx
          .update(playerTeamMember)
          .set({ leftAt: at })
          .where(
            and(
              eq(playerTeamMember.teamId, team.id),
              eq(playerTeamMember.steamId, steamId),
              isNull(playerTeamMember.leftAt)
            )
          )
      })
    },

    reconcile: async (ctx) => {
      const { parties } = await ctx.rcon.players.party()
      const now = new Date()
      await db.transaction(async (tx) => {
        const listedLeaders = new Set(
          parties.map((party) => {
            return party.leaderSteamId
          })
        )
        const open = await tx
          .select({ id: playerTeam.id, leader: playerTeam.leaderSteamId })
          .from(playerTeam)
          .where(
            and(
              eq(playerTeam.serverId, ctx.serverId),
              isNull(playerTeam.disbandedAt)
            )
          )
        await closeTeams(
          tx,
          open
            .filter((team) => {
              return !listedLeaders.has(team.leader)
            })
            .map((team) => {
              return team.id
            }),
          now,
          true
        )

        for (const party of parties) {
          const team = await getOrOpenTeam(
            tx,
            ctx.serverId,
            party.leaderSteamId,
            now,
            null
          )
          if (!team) continue
          const listed = new Set(
            party.members.map((member) => {
              return member.steamId
            })
          )
          const members = await tx
            .select({
              id: playerTeamMember.id,
              steamId: playerTeamMember.steamId,
            })
            .from(playerTeamMember)
            .where(
              and(
                eq(playerTeamMember.teamId, team.id),
                isNull(playerTeamMember.leftAt)
              )
            )
          const gone = members.filter((member) => {
            return !listed.has(member.steamId)
          })
          if (gone.length > 0) {
            await tx
              .update(playerTeamMember)
              .set({ leftAt: now, inferred: true })
              .where(
                inArray(
                  playerTeamMember.id,
                  gone.map((member) => {
                    return member.id
                  })
                )
              )
          }
          if (party.members.length === 0) continue
          await addMembers(
            tx,
            team.id,
            now,
            party.members.map((member) => {
              return {
                steamId: member.steamId,
                name: member.displayName,
                inferred: true,
              }
            })
          )
        }
      })
    },
  }
}
