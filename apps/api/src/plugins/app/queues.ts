import type { RedisHandle } from '@ormod/redis'
import { createRedisClient } from '@ormod/redis'
import type { Processor, WorkerOptions } from 'bullmq'
import { Queue, Worker } from 'bullmq'
import type { FastifyBaseLogger } from 'fastify'
import fp from 'fastify-plugin'

export interface QueuesPluginOptions {
  // false opens no connection and creates no queues or workers, for the unit
  // tests that run next to a redis they must not touch
  queues?: boolean
}

class JobQueues {
  private readonly queues: Queue[] = []
  private readonly workers: Worker[] = []

  constructor(
    private readonly connection: RedisHandle,
    private readonly log: FastifyBaseLogger
  ) {}

  queue(name: string): Queue {
    const queue = new Queue(name, { connection: this.connection.client })
    queue.on('error', (err) => {
      this.log.error({ err, queue: name }, 'queue error')
    })
    this.queues.push(queue)
    return queue
  }

  worker(
    name: string,
    processor: Processor,
    options: Omit<WorkerOptions, 'connection'> = {}
  ): Worker {
    const worker = new Worker(name, processor, {
      ...options,
      connection: this.connection.client,
    })
    worker.on('error', (err) => {
      this.log.error({ err, queue: name }, 'worker error')
    })
    this.workers.push(worker)
    return worker
  }

  async close(): Promise<void> {
    await Promise.all(
      this.workers.map((worker) => {
        return worker.close()
      })
    )
    await Promise.all(
      this.queues.map((queue) => {
        return queue.close()
      })
    )
    await this.connection.close()
  }
}

declare module 'fastify' {
  interface FastifyInstance {
    queues: JobQueues | undefined
  }
}

export default fp<QueuesPluginOptions>(
  async (fastify, opts) => {
    if (opts.queues === false) {
      fastify.decorate('queues', undefined)
      return
    }
    let down = false
    const connection = createRedisClient(fastify.config.REDIS_URL, {
      // blocking worker commands must wait, not fail after a few retries
      maxRetriesPerRequest: null,
      onError: (err) => {
        if (!down) {
          down = true
          fastify.log.error({ err }, 'queue redis is unreachable')
        }
      },
    })
    connection.client.on('ready', () => {
      if (down) {
        down = false
        fastify.log.info('queue redis is reachable again')
      }
    })
    const queues = new JobQueues(connection, fastify.log)
    fastify.decorate('queues', queues)
    fastify.addHook('onClose', async () => {
      await queues.close()
    })
  },
  { name: 'queues', dependencies: ['@fastify/env'] }
)
