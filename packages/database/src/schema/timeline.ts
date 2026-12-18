import { eq, sql } from 'drizzle-orm'
import { pgView } from 'drizzle-orm/pg-core'
import { anticheatAlert, chatMessage, playerDeath } from './activity.js'
import { gameAudit } from './audit.js'
import { base, baseAuth, baseClear } from './bases.js'
import { playerSession } from './players.js'

export const serverTimeline = pgView('server_timeline').as((qb) => {
  const chat = qb
    .select({
      serverId: chatMessage.serverId,
      occurredAt: chatMessage.occurredAt,
      kind: sql<string>`'chat'`.as('kind'),
      id: chatMessage.id,
      steamId: sql<string | null>`${chatMessage.steamId}`.as('steam_id'),
    })
    .from(chatMessage)
  const death = qb
    .select({
      serverId: playerDeath.serverId,
      occurredAt: playerDeath.occurredAt,
      kind: sql<string>`'death'`.as('kind'),
      id: playerDeath.id,
      steamId: sql<string | null>`${playerDeath.steamId}`.as('steam_id'),
    })
    .from(playerDeath)
  const alert = qb
    .select({
      serverId: anticheatAlert.serverId,
      occurredAt: anticheatAlert.occurredAt,
      kind: sql<string>`'anticheat'`.as('kind'),
      id: anticheatAlert.id,
      steamId: sql<string | null>`${anticheatAlert.steamId}`.as('steam_id'),
    })
    .from(anticheatAlert)
  const audit = qb
    .select({
      serverId: gameAudit.serverId,
      occurredAt: gameAudit.occurredAt,
      kind: sql<string>`'audit'`.as('kind'),
      id: gameAudit.id,
      steamId: sql<string | null>`${gameAudit.steamId}`.as('steam_id'),
    })
    .from(gameAudit)
  const joined = qb
    .select({
      serverId: playerSession.serverId,
      occurredAt: playerSession.joinedAt,
      kind: sql<string>`'join'`.as('kind'),
      id: playerSession.id,
      steamId: sql<string | null>`${playerSession.steamId}`.as('steam_id'),
    })
    .from(playerSession)
  // inferred auth rows carry the reconcile time, not an event time
  const baseAuthorized = qb
    .select({
      serverId: base.serverId,
      occurredAt: baseAuth.authorizedAt,
      kind: sql<string>`'base_auth'`.as('kind'),
      id: baseAuth.id,
      steamId: sql<string | null>`${baseAuth.steamId}`.as('steam_id'),
    })
    .from(baseAuth)
    .innerJoin(base, eq(baseAuth.baseId, base.id))
    .where(eq(baseAuth.inferred, false))
  const baseCleared = qb
    .select({
      serverId: base.serverId,
      occurredAt: baseClear.clearedAt,
      kind: sql<string>`case when ${baseClear.reason} = 'destroyed' then 'base_raid' else 'base_clear' end`.as(
        'kind'
      ),
      id: baseClear.id,
      steamId: sql<string | null>`null`.as('steam_id'),
    })
    .from(baseClear)
    .innerJoin(base, eq(baseClear.baseId, base.id))
  return chat
    .unionAll(death)
    .unionAll(alert)
    .unionAll(audit)
    .unionAll(joined)
    .unionAll(baseAuthorized)
    .unionAll(baseCleared)
})
