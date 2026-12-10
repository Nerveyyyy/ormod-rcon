import { sql } from 'drizzle-orm'
import { pgView } from 'drizzle-orm/pg-core'
import { anticheatAlert, chatMessage, playerDeath } from './activity.js'
import { gameAudit } from './audit.js'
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
  return chat.unionAll(death).unionAll(alert).unionAll(audit).unionAll(joined)
})
