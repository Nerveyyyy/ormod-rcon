import type { FastifySchema } from 'fastify'
import type { Handler } from '../../../app.js'
import type { LiveEvents } from '../../../rcon/live.js'

export const streamStatuses: Handler<FastifySchema> = async (
  request,
  reply
) => {
  const { live } = request.server
  const organizationId = request.organizationId!

  const onStatus = (change: LiveEvents['status'][0]) => {
    if (change.organizationId !== organizationId) return
    // a closed stream throws, and onClose already removed this listener
    reply.sse
      .send({
        event: 'status',
        data: { serverId: change.serverId, status: change.status },
      })
      .catch(() => {})
  }
  live.on('status', onStatus)
  reply.sse.onClose(() => {
    live.off('status', onStatus)
  })
  reply.sse.keepAlive()
  reply.sse.sendHeaders()
  // writeHead alone holds the headers back until the first message
  reply.raw.flushHeaders()
}
