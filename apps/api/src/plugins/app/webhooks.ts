import {
  and,
  anticheatAlert,
  banServer,
  eq,
  gt,
  inArray,
  isNull,
  player,
  server,
  sql,
  webhookRule,
} from '@ormod/database'
import type { JobsOptions } from 'bullmq'
import fp from 'fastify-plugin'
import type { Message } from '#lib/discord.js'
import { postToDiscord } from '#lib/discord.js'
import { kickMarker } from '#lib/kick.js'
import { computeFlags } from '#lib/player-flags.js'
import type { LiveEvents, LiveRecord } from '#rcon/live.js'
import type { KindOptions } from '#routes/webhooks/schemas.js'

export interface WebhooksPluginOptions {
  // lookups finish after a join, so the flag check waits for them
  flaggedJoinDelayMs?: number
}

type Rule = Omit<typeof webhookRule.$inferSelect, 'kind' | 'options'> &
  KindOptions
type Kind = Rule['kind']
type RuleOf<K extends Kind> = Extract<Rule, { kind: K }>
type RecordOf<T extends LiveRecord['topic']> = Extract<LiveRecord, { topic: T }>

interface Delivery {
  ruleId: string
  serverId: string
  message: Message
  // set when the post covers several servers
  footer?: string
}

const DELIVERY: JobsOptions = {
  attempts: 5,
  backoff: { type: 'exponential', delay: 2_000 },
  removeOnComplete: true,
  removeOnFail: 100,
}

const down = (state?: string): boolean => {
  return state === 'retrying' || state === 'auth_failed'
}

export default fp<WebhooksPluginOptions>(
  async (fastify, opts) => {
    const { queues, db, redis, live, log, encrypter } = fastify
    if (!queues) return

    const discord = queues.queue('discord')
    queues
      .worker(
        'discord',
        async (job) => {
          const { ruleId, serverId, message, footer } = job.data as Delivery
          const [row] = await db
            .select({ url: webhookRule.url, serverName: server.name })
            .from(webhookRule)
            .leftJoin(server, eq(server.id, serverId))
            .where(
              and(eq(webhookRule.id, ruleId), eq(webhookRule.enabled, true))
            )
          if (!row) return
          await postToDiscord(
            encrypter.decrypt(row.url, ruleId),
            message,
            footer ?? row.serverName ?? 'Unknown server'
          )
        },
        { concurrency: 5 }
      )
      .on('failed', (job, err) => {
        if (job && job.attemptsMade >= (job.opts.attempts ?? 1)) {
          log.error({ err, ruleId: job.data.ruleId }, 'discord delivery failed')
        }
      })

    const enabledRules = async <K extends Kind>(
      organizationId: string,
      kind: K
    ): Promise<RuleOf<K>[]> => {
      const rows = await db
        .select()
        .from(webhookRule)
        .where(
          and(
            eq(webhookRule.organizationId, organizationId),
            eq(webhookRule.kind, kind),
            eq(webhookRule.enabled, true)
          )
        )
      return rows as RuleOf<K>[]
    }

    const rulesOf = async <K extends Kind>(
      {
        organizationId,
        serverId,
      }: { organizationId: string; serverId: string },
      kind: K
    ): Promise<RuleOf<K>[]> => {
      return (await enabledRules(organizationId, kind)).filter((rule) => {
        return rule.serverIds.length === 0 || rule.serverIds.includes(serverId)
      })
    }

    const send = async (
      rules: Rule[],
      serverId: string,
      message: Message,
      footer?: string
    ) => {
      for (const rule of rules) {
        await discord.add(
          'send',
          { ruleId: rule.id, serverId, message, footer } satisfies Delivery,
          DELIVERY
        )
      }
    }

    const guard = (work: Promise<void>) => {
      work.catch((err) => {
        log.error({ err }, 'webhook matching failed')
      })
    }

    const chat = async (record: RecordOf<'chat'>) => {
      const { data } = record
      const matching = (await rulesOf(record, 'chat')).filter((rule) => {
        const { keywords } = rule.options
        const message = data.message.toLowerCase()
        return (
          keywords.length === 0 ||
          keywords.some((keyword) => {
            return message.includes(keyword.toLowerCase())
          })
        )
      })
      await send(matching, record.serverId, {
        title: 'Chat message',
        description: data.message,
        fields: [
          { name: 'Player', value: data.name },
          { name: 'SteamID', value: data.steamId },
          { name: 'Channel', value: data.channel },
        ],
        at: data.occurredAt.toISOString(),
      })
    }

    const death = async (record: RecordOf<'death'>) => {
      const { data } = record
      const matching = (await rulesOf(record, 'death')).filter((rule) => {
        const { minDistance = 0, headshotOnly } = rule.options
        return (
          (data.distance ?? 0) >= minDistance &&
          (!headshotOnly || data.headshot)
        )
      })
      await send(matching, record.serverId, {
        title: 'Player death',
        fields: [
          { name: 'Player', value: data.steamId },
          { name: 'Killer', value: data.killerName ?? data.killer ?? '-' },
          { name: 'Weapon', value: data.weapon ?? '-' },
          { name: 'Cause', value: data.cause ?? '-' },
          { name: 'Distance', value: `${Math.round(data.distance ?? 0)} m` },
          { name: 'Headshot', value: data.headshot ? 'yes' : 'no' },
        ],
        at: data.occurredAt.toISOString(),
      })
    }

    const anticheat = async (record: RecordOf<'anticheat'>) => {
      const { data } = record
      const matching = (await rulesOf(record, 'anticheat')).filter((rule) => {
        const { violations } = rule.options
        return !violations?.length || violations.includes(data.violation)
      })
      await send(matching, record.serverId, {
        title: 'Anticheat alert',
        fields: [
          { name: 'Player', value: data.steamId },
          { name: 'Violation', value: data.violation },
        ],
        at: data.occurredAt.toISOString(),
      })
    }

    const anticheatBurst = async (record: RecordOf<'anticheat'>) => {
      const { data, serverId } = record
      for (const rule of await rulesOf(record, 'anticheat_burst')) {
        const window = rule.options.windowMinutes * 60_000
        const time = data.occurredAt.getTime()
        const [row] = await db
          .select({ total: sql<number>`count(*)::int` })
          .from(anticheatAlert)
          .where(
            and(
              eq(anticheatAlert.serverId, serverId),
              eq(anticheatAlert.steamId, data.steamId),
              gt(anticheatAlert.occurredAt, new Date(time - window))
            )
          )
        const total = row?.total ?? 0
        if (total < rule.options.count) continue
        const latch = await redis.set(
          `burst:${rule.id}:${serverId}:${data.steamId}`,
          '1',
          'PX',
          window,
          'NX'
        )
        if (latch !== 'OK') continue
        await send([rule], serverId, {
          title: 'Anticheat burst',
          fields: [
            { name: 'Player', value: data.steamId },
            { name: 'Alerts', value: String(total) },
            { name: 'Window', value: `${rule.options.windowMinutes} min` },
          ],
          at: data.occurredAt.toISOString(),
        })
      }
    }

    const restart = async (record: RecordOf<'game_audit'>) => {
      if (record.data.kind !== 'restart') return
      await send(await rulesOf(record, 'restart'), record.serverId, {
        title: 'Server restarted',
        fields: [],
        at: record.data.occurredAt.toISOString(),
      })
    }

    const command = async (record: RecordOf<'game_audit'>) => {
      const { data, organizationId, serverId } = record
      if (data.kind !== 'command_executed' || !data.command) return
      const text = data.command.trim()
      const word = (text.split(/\s/, 1)[0] ?? '').toLowerCase()
      const matching = (await rulesOf(record, 'command')).filter((rule) => {
        const { commands } = rule.options
        return commands.length === 0 || commands.includes(word)
      })
      if (matching.length === 0) return
      const steamId = data.steamId ?? '-'
      const [known] = await db
        .select({ name: player.name })
        .from(player)
        .where(
          and(
            eq(player.organizationId, organizationId),
            eq(player.steamId, steamId)
          )
        )
      await send(matching, serverId, {
        title: 'In-game command',
        description: text,
        fields: [
          { name: 'Player', value: known?.name ?? steamId },
          { name: 'SteamID', value: steamId },
        ],
        at: data.occurredAt.toISOString(),
      })
    }

    const moderation = async (record: RecordOf<'game_audit'>) => {
      const { data, serverId } = record
      if ((data.kind !== 'ban' && data.kind !== 'kick') || !data.steamId) return
      const isBan = data.kind === 'ban'
      // a panel kick leaves a marker, its echo takes it and posts nothing
      if (!isBan && (await redis.del(kickMarker(serverId, data.steamId))))
        return
      const matching = (await rulesOf(record, 'moderation')).filter((rule) => {
        return isBan ? rule.options.bans : rule.options.kicks
      })
      if (matching.length === 0) return
      // a panel ban reaches the game as a ban command and comes back here
      if (isBan) {
        const [panelBan] = await db
          .select({ id: banServer.id })
          .from(banServer)
          .where(
            and(
              eq(banServer.serverId, serverId),
              eq(banServer.steamId, data.steamId),
              eq(banServer.source, 'panel'),
              isNull(banServer.liftedAt)
            )
          )
          .limit(1)
        if (panelBan) return
      }
      await send(matching, serverId, {
        title: isBan ? 'Player banned' : 'Player kicked',
        fields: [
          { name: 'Player', value: data.steamId },
          { name: 'Reason', value: data.reason ?? '-' },
        ],
        at: data.occurredAt.toISOString(),
      })
    }

    const panelModeration = async (action: LiveEvents['moderation'][0]) => {
      const { organizationId, kind, steamId, reason, serverIds } = action
      if (serverIds.length === 0) return
      const servers = await db
        .select({ id: server.id, name: server.name })
        .from(server)
        .where(inArray(server.id, serverIds))
      const isBan = kind === 'ban'
      const rules = await enabledRules(organizationId, 'moderation')
      for (const rule of rules) {
        if (!(isBan ? rule.options.bans : rule.options.kicks)) continue
        const hit = servers.filter(({ id }) => {
          return rule.serverIds.length === 0 || rule.serverIds.includes(id)
        })
        if (hit.length === 0) continue
        const names = hit
          .map(({ name }) => {
            return name
          })
          .join(', ')
        await send(
          [rule],
          hit[0]!.id,
          {
            title: isBan ? 'Player banned' : 'Player kicked',
            fields: [
              { name: 'Player', value: steamId },
              { name: 'Reason', value: reason ?? '-' },
              { name: 'Servers', value: names },
            ],
            at: new Date().toISOString(),
          },
          names
        )
      }
    }

    const checkFlaggedJoin = async (record: RecordOf<'session'>) => {
      const { data, organizationId, serverId } = record
      const computed = await computeFlags(db, organizationId, [data.steamId])
      const playerFlags = computed.get(data.steamId) ?? []
      for (const rule of await rulesOf(record, 'flagged_join')) {
        const hit = playerFlags.filter((flag) => {
          return rule.options.flags.includes(flag)
        })
        if (hit.length === 0) continue
        await send([rule], serverId, {
          title: 'Flagged player joined',
          fields: [
            { name: 'Player', value: data.name },
            { name: 'SteamID', value: data.steamId },
            { name: 'Flags', value: hit.join(', ') },
          ],
          at: new Date().toISOString(),
        })
      }
    }

    const flaggedJoin = async (record: RecordOf<'session'>) => {
      if (record.data.leftAt || record.data.inferred) return
      if ((await rulesOf(record, 'flagged_join')).length === 0) return
      setTimeout(() => {
        guard(checkFlaggedJoin(record))
      }, opts.flaggedJoinDelayMs ?? 60_000).unref()
    }

    const lastState = new Map<string, string>()
    const serverUpOrDown = async (
      origin: { organizationId: string; serverId: string },
      state: string
    ) => {
      const before = lastState.get(origin.serverId)
      lastState.set(origin.serverId, state)
      // a panel boot connects every server, which is not news
      const online = state === 'online' && down(before)
      const offline = before === 'online' && down(state)
      if (!online && !offline) return
      const kind = online ? 'server_online' : 'server_offline'
      await send(await rulesOf(origin, kind), origin.serverId, {
        title: online ? 'Server online' : 'Server offline',
        fields: [],
        at: new Date().toISOString(),
      })
    }

    const slowSince = new Map<string, { since: number; fired: boolean }>()
    const performance = async (
      origin: { organizationId: string; serverId: string },
      fps: number
    ) => {
      for (const rule of await rulesOf(origin, 'performance')) {
        const { minFps, forSeconds } = rule.options
        const key = `${rule.id}:${origin.serverId}`
        const now = Date.now()
        const message = (title: string): Message => {
          return {
            title,
            fields: [
              { name: 'FPS', value: String(Math.round(fps)) },
              { name: 'Minimum', value: String(minFps) },
            ],
            at: new Date(now).toISOString(),
          }
        }
        const state = slowSince.get(key)
        if (fps >= minFps) {
          slowSince.delete(key)
          if (state?.fired) {
            await send(
              [rule],
              origin.serverId,
              message('Server performance recovered')
            )
          }
        } else if (!state) {
          slowSince.set(key, { since: now, fired: false })
        } else if (!state.fired && now - state.since >= forSeconds * 1000) {
          state.fired = true
          await send(
            [rule],
            origin.serverId,
            message('Server performance dropped')
          )
        }
      }
    }

    live.on('record', (record) => {
      switch (record.topic) {
        case 'chat':
          guard(chat(record))
          break
        case 'death':
          guard(death(record))
          break
        case 'anticheat':
          guard(anticheat(record))
          guard(anticheatBurst(record))
          break
        case 'game_audit':
          guard(restart(record))
          guard(moderation(record))
          guard(command(record))
          break
        case 'session':
          guard(flaggedJoin(record))
          break
      }
    })
    live.on('moderation', (action) => {
      guard(panelModeration(action))
    })
    live.on('status', (origin) => {
      guard(serverUpOrDown(origin, origin.status.state))
    })
    live.on('info', (origin) => {
      guard(performance(origin, origin.info.fps))
    })
  },
  {
    name: 'webhooks',
    dependencies: ['database', 'encrypter', 'redis', 'queues', 'rcon'],
  }
)
