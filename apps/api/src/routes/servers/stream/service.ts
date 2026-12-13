import { canOnServer } from '@ormod/auth'
import { eq, server } from '@ormod/database'
import type { Handler } from '../../../lib/server.js'
import type { LiveEvents } from '../../../rcon/live.js'
import type { InfoEvent, StatusEvent } from './schemas.js'

export const streamStatuses: Handler = async (request, reply) => {
  const { db, live, rcon } = request.server
  const { organizationId, grants } = request.member
  const readable = (serverId: string) => {
    return canOnServer(grants, { server: ['read'] }, serverId)
  }
  const servers = (
    await db
      .select({ id: server.id })
      .from(server)
      .where(eq(server.organizationId, organizationId))
  ).filter(({ id }) => {
    return readable(id)
  })

  // a closed stream throws, and onClose already removed these listeners
  const push = (event: string, data: StatusEvent | InfoEvent) => {
    reply.sse.send({ event, data }).catch(() => {})
  }
  const onStatus = (change: LiveEvents['status'][0]) => {
    if (change.organizationId !== organizationId) return
    if (!readable(change.serverId)) return
    push('status', { serverId: change.serverId, status: change.status })
  }
  const onInfo = (change: LiveEvents['info'][0]) => {
    if (change.organizationId !== organizationId) return
    if (!readable(change.serverId)) return
    push('info', { serverId: change.serverId, info: change.info })
  }
  live.on('status', onStatus)
  live.on('info', onInfo)
  reply.sse.onClose(() => {
    live.off('status', onStatus)
    live.off('info', onInfo)
  })
  reply.sse.keepAlive()
  reply.sse.sendHeaders()
  // writeHead alone holds the headers back until the first message
  reply.raw.flushHeaders()
  for (const { id } of servers) {
    push('status', { serverId: id, status: rcon.status(id) })
    const info = rcon.lastInfo(id)
    if (info) push('info', { serverId: id, info })
  }
}
