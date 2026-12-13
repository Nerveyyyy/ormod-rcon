import fp from 'fastify-plugin'
import { HOUR_MS } from '../../lib/schemas.js'
import { pollWatched, purgePolled } from '../../rcon/watch.js'

const TICK_MS = 60_000

export default fp(
  async (fastify) => {
    const { queues, db, redis, rcon, log } = fastify
    if (!queues) return

    // one queue and one worker, a tick polls and an hourly job purges
    const queue = queues.queue('watch')
    const opts = { removeOnComplete: true, removeOnFail: true }
    await queue.upsertJobScheduler(
      'poll',
      { every: TICK_MS },
      { name: 'poll', opts }
    )
    await queue.upsertJobScheduler(
      'purge',
      { every: HOUR_MS },
      { name: 'purge', opts }
    )
    queues
      .worker('watch', async (job) => {
        if (job.name === 'purge') return purgePolled(db)
        await pollWatched({ db, redis, rcon, log })
      })
      .on('failed', (_job, err) => {
        log.error({ err }, 'watch job failed')
      })
  },
  { name: 'watch', dependencies: ['database', 'redis', 'queues', 'rcon'] }
)
