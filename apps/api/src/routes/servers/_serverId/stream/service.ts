import { assertServer } from '../../../../lib/assert-server.js'
import type { Handler } from '../../../../lib/server.js'
import type { LiveEvents, LiveRecord } from '../../../../rcon/live.js'
import type { streamServerSchema } from './schemas.js'

export const streamServer: Handler<typeof streamServerSchema> = async (
  request,
  reply
) => {
  const { db, live } = request.server
  const { serverId } = request.params

  await assertServer(db, request.member.organizationId, serverId)

  // a closed stream throws, and onClose already removed these listeners
  const push = (event: string, data: unknown, id?: string) => {
    reply.sse.send({ event, id, data }).catch(() => {})
  }
  const onStatus = (change: LiveEvents['status'][0]) => {
    if (change.serverId === serverId) push('status', change.status)
  }
  const onInfo = (change: LiveEvents['info'][0]) => {
    if (change.serverId === serverId) push('info', change.info)
  }
  const onRecord = (record: LiveRecord) => {
    if (record.serverId !== serverId) return
    push(record.topic, record.data, record.data.id)
  }

  live.on('status', onStatus)
  live.on('info', onInfo)
  live.on('record', onRecord)
  reply.sse.onClose(() => {
    live.off('status', onStatus)
    live.off('info', onInfo)
    live.off('record', onRecord)
  })
  reply.sse.keepAlive()
  reply.sse.sendHeaders()
  // writeHead alone holds the headers back until the first message
  reply.raw.flushHeaders()
}
