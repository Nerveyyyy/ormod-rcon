import {
  and,
  eq,
  inArray,
  isNull,
  playerSession,
  schedule,
  server,
} from '@ormod/database'
import fp from 'fastify-plugin'
import type { Rcon } from 'ormod-rcon'
import { recordAudit } from '#lib/audit.js'
import { sendKick } from '#lib/kick.js'
import { recordServerAdmin } from '#rcon/admins.js'
import type { ScheduleJob } from '#routes/schedules/schemas.js'

type Row = typeof schedule.$inferSelect

declare module 'fastify' {
  interface FastifyInstance {
    schedules: {
      sync: (row: Row) => Promise<void>
      remove: (scheduleId: string) => Promise<void>
      // schedule id to the time of its next run, from one read of Redis
      nextRuns: () => Promise<Map<string, number>>
    }
  }
}

const run = (rcon: Rcon, job: ScheduleJob) => {
  switch (job.action) {
    case 'announce':
      return rcon.server.announce(job.params.message)
    case 'set_time':
      return rcon.server.setTime(job.params.time)
    case 'set_weather':
      return rcon.server.setWeather(job.params.weather)
    case 'update_settings':
      return rcon.server.setSetting(job.params.setting, job.params.value)
    case 'respawn_loot':
      return rcon.server.respawnLoot()
    case 'shutdown':
      return rcon.server.shutdown()
    case 'message_player':
      return rcon.players.message(job.params.steamId, job.params.message)
    case 'teleport_player': {
      const { steamId, to } = job.params
      return rcon.players.teleport(steamId, 'steamId' in to ? to.steamId : to)
    }
    case 'add_to_whitelist':
      return rcon.whitelist.add(job.params.steamId)
    case 'remove_from_whitelist':
      return rcon.whitelist.remove(job.params.steamId)
    case 'set_admin':
      return rcon.admins.set(job.params.steamId, job.params.permission)
    case 'remove_admin':
      return rcon.admins.remove(job.params.steamId)
  }
}

// the audit action of the matching route
const AUDIT_ACTIONS: Record<ScheduleJob['action'], string> = {
  announce: 'server.announce',
  set_time: 'server.set_time',
  set_weather: 'server.set_weather',
  update_settings: 'server.update_settings',
  respawn_loot: 'server.respawn_loot',
  shutdown: 'server.shutdown',
  message_player: 'player.message',
  kick_player: 'player.kick',
  teleport_player: 'player.teleport',
  add_to_whitelist: 'whitelist.add',
  remove_from_whitelist: 'whitelist.remove',
  set_admin: 'admin.set',
  remove_admin: 'admin.remove',
}

// these run only where the player is in the game right now
const PLAYER_ACTIONS = new Set<ScheduleJob['action']>([
  'message_player',
  'kick_player',
  'teleport_player',
])

// a missed run is dropped, so a panel that was down does not fire it on boot
const MAX_LATE_MS = 60_000

// BullMQ needs an interval, a one-off schedule stops after its first run
const ONCE_EVERY_MS = 86_400_000

const repeatOf = (row: Row) => {
  if (row.pattern) return { pattern: row.pattern, tz: row.tz ?? undefined }
  if (row.runAt) {
    return { every: ONCE_EVERY_MS, startDate: row.runAt, limit: 1 }
  }
  const every = row.everyMs!
  // A start date in the past would fire at once, so the date is the next slot
  // on the grid of the last save. A boot or a repeated sync keeps that grid.
  const anchor = row.updatedAt.getTime()
  const elapsed = Math.max(0, Date.now() - anchor)
  return {
    every,
    startDate: anchor + (Math.floor(elapsed / every) + 1) * every,
  }
}

export default fp(
  async (fastify) => {
    const { queues, db, redis, rcon, live, log } = fastify
    if (!queues) {
      const noop = async () => {}
      fastify.decorate('schedules', {
        sync: noop,
        remove: noop,
        nextRuns: async () => {
          return new Map()
        },
      })
      return
    }
    const queue = queues.queue('schedules')

    const remove = async (scheduleId: string) => {
      await queue.removeJobScheduler(scheduleId)
    }

    // one job scheduler per enabled schedule, with the schedule id as its id
    const sync = async (row: Row) => {
      if (!row.enabled) return remove(row.id)
      await queue.upsertJobScheduler(row.id, repeatOf(row), {
        name: 'run',
        data: { scheduleId: row.id },
        opts: { removeOnComplete: true, removeOnFail: true },
      })
    }

    const nextRuns = async () => {
      const entries: [string, number][] = []
      for (const { key, next } of await queue.getJobSchedulers(0, -1)) {
        if (next !== undefined) entries.push([key, next])
      }
      return new Map(entries)
    }

    fastify.decorate('schedules', { sync, remove, nextRuns })

    const runOnServers = async (row: Row, job: ScheduleJob) => {
      const servers = await db
        .select({ id: server.id })
        .from(server)
        .where(
          and(
            eq(server.organizationId, row.organizationId),
            row.serverIds.length > 0
              ? inArray(server.id, row.serverIds)
              : undefined
          )
        )
      const target = 'steamId' in job.params ? job.params.steamId : null
      let inGame: Set<string> | null = null
      if (target && PLAYER_ACTIONS.has(job.action)) {
        const sessions = await db
          .select({ serverId: playerSession.serverId })
          .from(playerSession)
          .where(
            and(
              eq(playerSession.steamId, target),
              isNull(playerSession.leftAt),
              inArray(
                playerSession.serverId,
                servers.map(({ id }) => {
                  return id
                })
              )
            )
          )
        inGame = new Set(
          sessions.map(({ serverId }) => {
            return serverId
          })
        )
      }
      const runOn = async (serverId: string) => {
        if (inGame && !inGame.has(serverId)) return
        let client: Rcon
        try {
          client = rcon.client(serverId, row.organizationId)
        } catch {
          log.info(
            { scheduleId: row.id, serverId },
            'scheduled run skipped an offline server'
          )
          return
        }
        try {
          if (job.action === 'kick_player') {
            const { steamId, reason } = job.params
            await sendKick(redis, client, serverId, steamId, reason)
            live.emit('moderation', {
              organizationId: row.organizationId,
              kind: 'kick',
              steamId,
              reason: reason ?? null,
              serverIds: [serverId],
            })
          } else if (job.action === 'remove_admin') {
            // the level is only known now, and removing a server level is the
            // owner's call, which a schedule cannot show
            const { admins } = await client.admins.list()
            const level = admins.find((entry) => {
              return entry.steamId === job.params.steamId
            })?.permission
            if (level === 'server') {
              log.info(
                { scheduleId: row.id, serverId },
                'scheduled run skipped a server level admin'
              )
              return
            }
            await run(client, job)
          } else {
            await run(client, job)
          }
          if (job.action === 'set_admin' || job.action === 'remove_admin') {
            await recordServerAdmin(
              db,
              row.organizationId,
              serverId,
              job.params.steamId,
              job.action === 'set_admin' ? job.params.permission : null
            )
          }
        } catch (err) {
          log.error(
            { err, scheduleId: row.id, serverId },
            'scheduled action failed'
          )
          return
        }
        try {
          await recordAudit(db, live, {
            organizationId: row.organizationId,
            actorType: 'schedule',
            actorId: row.id,
            actorLabel: row.name,
            serverId,
            action: AUDIT_ACTIONS[job.action],
            target,
            // keyed by the setting name like the settings route body, so a
            // password setting is redacted
            details:
              job.action === 'update_settings'
                ? { [job.params.setting]: job.params.value }
                : job.params,
          })
        } catch (err) {
          log.error(
            { err, scheduleId: row.id, serverId },
            'scheduled action audit failed'
          )
        }
      }
      await Promise.all(
        servers.map(({ id }) => {
          return runOn(id)
        })
      )
    }

    const runSchedule = async (scheduleId: string, dueAt: number) => {
      const [row] = await db
        .select()
        .from(schedule)
        .where(eq(schedule.id, scheduleId))
      if (!row?.enabled) return
      // a one-off that came due while the panel was down is judged by its date
      const due = row.runAt?.getTime() ?? dueAt
      if (Date.now() - due <= MAX_LATE_MS) {
        await runOnServers(row, {
          action: row.action,
          params: row.params,
        } as ScheduleJob)
      }
      if (row.runAt) {
        await db
          .update(schedule)
          .set({ enabled: false })
          .where(eq(schedule.id, row.id))
        await remove(row.id)
      }
    }

    queues
      .worker('schedules', async (job) => {
        // BullMQ names a scheduler job repeat:<scheduler id>:<due time>
        const dueAt = Number(job.id!.split(':').at(-1))
        await runSchedule(job.data.scheduleId, dueAt)
      })
      .on('failed', (job, err) => {
        log.error({ err, jobId: job?.id }, 'schedule job failed')
      })

    // the table is the source of truth, a scheduler without a row goes
    fastify.addHook('onReady', async () => {
      const rows = await db
        .select()
        .from(schedule)
        .where(eq(schedule.enabled, true))
      for (const row of rows) await sync(row)
      const wanted = new Set(
        rows.map((row) => {
          return row.id
        })
      )
      for (const { key } of await queue.getJobSchedulers(0, -1)) {
        if (!wanted.has(key)) await remove(key)
      }
    })
  },
  {
    name: 'schedules',
    dependencies: ['database', 'queues', 'rcon', 'redis'],
  }
)
