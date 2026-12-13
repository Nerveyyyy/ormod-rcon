import { randomUUIDv7 } from 'node:crypto'
import { setTimeout as sleep } from 'node:timers/promises'
import {
  and,
  auditLog,
  eq,
  organization,
  playerSession,
  schedule,
  server,
} from '@ormod/database'
import { createRedisClient } from '@ormod/redis'
import type { JobsOptions } from 'bullmq'
import { Queue } from 'bullmq'
import type { FastifyInstance } from 'fastify'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import {
  asUser,
  bootApp,
  call,
  settle,
  startApp,
} from '../helpers/integration.js'
import type { StubRcon } from '../helpers/stub-rcon.js'
import { stubFactory } from '../helpers/stub-rcon.js'

// never due during a test run
const YEARLY = '0 0 1 1 *'

const STEAM_ID = '76561198000000001'
const OTHER_STEAM_ID = '76561198000000002'

interface ActionCase {
  action: string
  params: object
  cmd: string
  data: object | undefined
  audit: string
  // the player the action targets, who has to be in the game
  steamId?: string
}

const ACTIONS: ActionCase[] = [
  {
    action: 'announce',
    params: { message: 'restart soon' },
    cmd: 'announce',
    data: { message: 'restart soon' },
    audit: 'server.announce',
  },
  {
    action: 'set_time',
    params: { time: 600 },
    cmd: 'settime',
    data: { time: 600 },
    audit: 'server.set_time',
  },
  {
    action: 'set_weather',
    params: { weather: 'clear' },
    cmd: 'setweather',
    data: { weather: 'clear' },
    audit: 'server.set_weather',
  },
  {
    action: 'respawn_loot',
    params: {},
    cmd: 'forcerespawnloot',
    data: undefined,
    audit: 'server.respawn_loot',
  },
  {
    action: 'update_settings',
    params: { setting: 'MaxPlayers', value: 20 },
    cmd: 'setserversetting',
    data: { setting: 'MaxPlayers', value: '20' },
    audit: 'server.update_settings',
  },
  {
    action: 'shutdown',
    params: {},
    cmd: 'shutdown',
    data: undefined,
    audit: 'server.shutdown',
  },
  {
    action: 'message_player',
    params: { steamId: STEAM_ID, message: 'hello there' },
    cmd: 'privatemessage',
    data: { steamId: STEAM_ID, message: 'hello there' },
    audit: 'player.message',
    steamId: STEAM_ID,
  },
  {
    action: 'kick_player',
    params: { steamId: STEAM_ID, reason: 'afk' },
    cmd: 'kick',
    data: { steamId: STEAM_ID, reason: 'afk' },
    audit: 'player.kick',
    steamId: STEAM_ID,
  },
  {
    action: 'teleport_player',
    params: { steamId: STEAM_ID, to: { steamId: OTHER_STEAM_ID } },
    cmd: 'teleport',
    data: { steamId: STEAM_ID, target: OTHER_STEAM_ID },
    audit: 'player.teleport',
    steamId: STEAM_ID,
  },
  {
    action: 'add_to_whitelist',
    params: { steamId: STEAM_ID },
    cmd: 'whitelist',
    data: { steamId: STEAM_ID },
    audit: 'whitelist.add',
    steamId: STEAM_ID,
  },
  {
    action: 'remove_from_whitelist',
    params: { steamId: STEAM_ID },
    cmd: 'removewhitelist',
    data: { steamId: STEAM_ID },
    audit: 'whitelist.remove',
    steamId: STEAM_ID,
  },
  {
    action: 'set_admin',
    params: { steamId: STEAM_ID, permission: 'admin' },
    cmd: 'setpermissions',
    data: { steamId: STEAM_ID, permission: 'admin' },
    audit: 'admin.set',
    steamId: STEAM_ID,
  },
  {
    action: 'remove_admin',
    params: { steamId: STEAM_ID },
    cmd: 'removepermissions',
    data: { steamId: STEAM_ID },
    audit: 'admin.remove',
    steamId: STEAM_ID,
  },
]

const PLAYER_ACTIONS = new Set([
  'message_player',
  'kick_player',
  'teleport_player',
])

describe('/api/schedules', () => {
  let app: FastifyInstance
  let owner = ''
  let admin = ''
  let member = ''
  let organizationId = ''
  let counter = 0
  let queue: Queue
  let queueRedis: ReturnType<typeof createRedisClient>
  const stubs = stubFactory()

  const make = async (cookie: string, body: object) => {
    const res = await call(app, cookie, 'POST', '/api/schedules', {
      name: 'Nightly',
      action: 'announce',
      params: { message: 'hello' },
      pattern: YEARLY,
      ...body,
    })
    expect(res.statusCode, res.body).toBe(201)
    return res.json() as { id: string; name: string }
  }

  const makeServer = async (online = true) => {
    counter += 1
    const res = await app.inject({
      method: 'POST',
      url: '/api/servers',
      headers: { cookie: owner },
      payload: {
        name: `Schedules ${counter}`,
        host: `schedules${counter}.example.com`,
        port: 27_015,
        password: 'rcon-secret',
      },
    })
    expect(res.statusCode).toBe(201)
    const { id, host } = res.json() as { id: string; host: string }
    const stub = stubs.latest(host)!
    stub.handlers.set('getplayers', () => {
      return { players: [] }
    })
    stub.handlers.set('getadmins', () => {
      return { admins: [] }
    })
    if (online) {
      stub.becomeReady()
      await vi.waitFor(() => {
        expect(app.rcon.status(id).state).toBe('online')
      })
      await settle(app, stub)
    }
    return { id, stub }
  }

  const commands = (stub: StubRcon, cmd: string) => {
    return stub.sent.filter((c) => {
      return c.cmd === cmd
    })
  }

  const schedulerKeys = async () => {
    return (await queue.getJobSchedulers(0, -1)).map((entry) => {
      return entry.key
    })
  }

  const audits = (serverId: string, action: string) => {
    return app.db
      .select()
      .from(auditLog)
      .where(and(eq(auditLog.serverId, serverId), eq(auditLog.action, action)))
  }

  const join = (serverId: string, steamId = STEAM_ID) => {
    return app.db.insert(playerSession).values({
      serverId,
      steamId,
      joinedAt: new Date(),
      name: 'Alex',
    })
  }

  // the id is the one BullMQ gives a scheduler job, the plugin reads the due
  // time from it
  const run = async (scheduleId: string, dueAt = Date.now()) => {
    const options: JobsOptions = { jobId: `repeat:${scheduleId}:${dueAt}` }
    const job = await queue.add('run', { scheduleId }, options)
    await vi.waitFor(async () => {
      expect(await job.isCompleted()).toBe(true)
    })
  }

  beforeAll(async () => {
    const started = await startApp({}, { createRcon: stubs.createRcon })
    app = started.app
    owner = await asUser(app, 'owner')
    admin = await asUser(app, 'admin')
    member = await asUser(app, 'member')
    const [org] = await app.db.select().from(organization)
    organizationId = org!.id
    queueRedis = createRedisClient(started.containers.redisUrl, {
      maxRetriesPerRequest: null,
    })
    queue = new Queue('schedules', { connection: queueRedis.client })
  })

  afterAll(async () => {
    await queue?.close()
    await queueRedis?.close()
    await app?.close()
  })

  describe('crud', () => {
    it('creates, reads, updates and deletes a schedule', async () => {
      const { id } = await make(admin, {
        name: 'Restart notice',
        tz: 'Europe/Stockholm',
      })

      const got = await call(app, admin, 'GET', `/api/schedules/${id}`)
      expect(got.statusCode).toBe(200)
      expect(got.json()).toMatchObject({
        id,
        name: 'Restart notice',
        enabled: true,
        action: 'announce',
        params: { message: 'hello' },
        serverIds: [],
        pattern: YEARLY,
        tz: 'Europe/Stockholm',
        everyMs: null,
        runAt: null,
      })

      const list = await call(app, admin, 'GET', '/api/schedules')
      expect(
        list.json().items.map((s: { id: string }) => {
          return s.id
        })
      ).toContain(id)

      const patched = await call(app, admin, 'PATCH', `/api/schedules/${id}`, {
        name: 'Renamed',
        pattern: null,
        tz: null,
        everyMs: 3_600_000,
        action: 'set_time',
        params: { time: 1200 },
      })
      expect(patched.statusCode, patched.body).toBe(200)
      expect(patched.json()).toMatchObject({
        name: 'Renamed',
        action: 'set_time',
        params: { time: 1200 },
        pattern: null,
        everyMs: 3_600_000,
      })

      const removed = await call(app, admin, 'DELETE', `/api/schedules/${id}`)
      expect(removed.statusCode).toBe(200)
      expect(removed.json()).toMatchObject({ id, name: 'Renamed' })
      expect(
        (await call(app, admin, 'GET', `/api/schedules/${id}`)).statusCode
      ).toBe(404)
      expect(
        (await call(app, admin, 'GET', `/api/schedules/${id}`)).json().code
      ).toBe('SCHEDULE_NOT_FOUND')

      for (const action of [
        'schedule.create',
        'schedule.update',
        'schedule.delete',
      ]) {
        await vi.waitFor(async () => {
          const rows = await app.db
            .select()
            .from(auditLog)
            .where(and(eq(auditLog.action, action), eq(auditLog.target, id)))
          expect(rows, action).toHaveLength(1)
          if (action === 'schedule.delete') {
            expect(rows[0]?.targetLabel).toBe('Renamed')
          }
        })
      }
    })

    it('accepts actions with no params', async () => {
      const respawn = await make(admin, {
        action: 'respawn_loot',
        params: undefined,
      })
      const got = await call(app, admin, 'GET', `/api/schedules/${respawn.id}`)
      expect(got.json()).toMatchObject({ action: 'respawn_loot', params: {} })
    })

    it('rejects timing and params the scheduler cannot run', async () => {
      const base = { name: 'x', action: 'announce', params: { message: 'hi' } }
      const bad: [object, string][] = [
        [{ ...base }, 'neither pattern nor everyMs'],
        [{ ...base, pattern: YEARLY, everyMs: 60_000 }, 'both'],
        [{ ...base, pattern: 'not a cron' }, 'bad pattern'],
        [{ ...base, pattern: YEARLY, tz: 'Mars/Base' }, 'bad zone'],
        [{ ...base, everyMs: 60_000, tz: 'UTC' }, 'tz with every'],
        [{ ...base, everyMs: 1000 }, 'interval under a minute'],
        [{ ...base, runAt: new Date(Date.now() - 1000).toISOString() }, 'past'],
        [{ ...base, runAt: 'tomorrow' }, 'runAt that is no date'],
        [
          {
            ...base,
            runAt: new Date(Date.now() + 60_000).toISOString(),
            everyMs: 60_000,
          },
          'runAt with everyMs',
        ],
        [
          {
            ...base,
            runAt: new Date(Date.now() + 60_000).toISOString(),
            pattern: YEARLY,
          },
          'runAt with pattern',
        ],
        [
          { ...base, pattern: YEARLY, params: { message: '' } },
          'empty message',
        ],
        [{ ...base, pattern: YEARLY, action: 'set_time' }, 'wrong params'],
        [{ ...base, pattern: YEARLY, action: 'reboot' }, 'unknown action'],
        [{ ...base, pattern: YEARLY, name: 'a\0b' }, 'NUL in name'],
        [
          { ...base, pattern: YEARLY, params: { message: 'a\0b' } },
          'NUL in message',
        ],
        [
          {
            ...base,
            pattern: YEARLY,
            action: 'update_settings',
            params: { setting: 'a\0b', value: 'x' },
          },
          'NUL in setting',
        ],
        [
          {
            ...base,
            pattern: YEARLY,
            action: 'update_settings',
            params: { setting: 'MaxPlayers', value: 'a\0b' },
          },
          'NUL in value',
        ],
      ]
      for (const [body, label] of bad) {
        const res = await call(app, admin, 'POST', '/api/schedules', body)
        expect(res.statusCode, label).toBe(400)
      }

      const { id } = await make(admin, {})
      const halves: [object, string][] = [
        [{ tz: 'UTC' }, 'tz alone'],
        [{ pattern: null }, 'pattern removed, no everyMs'],
        [{ params: { message: 'x' } }, 'params without action'],
        [{ action: 'set_time' }, 'action without params'],
      ]
      for (const [body, label] of halves) {
        const res = await call(
          app,
          admin,
          'PATCH',
          `/api/schedules/${id}`,
          body
        )
        expect(res.statusCode, label).toBe(400)
      }
      const badCron = await call(app, admin, 'PATCH', `/api/schedules/${id}`, {
        pattern: 'not a cron',
      })
      expect(badCron.json().code).toBe('INVALID_CRON')
    })

    it('answers 404 for a server of another community', async () => {
      const [other] = await app.db
        .insert(organization)
        .values({
          id: randomUUIDv7(),
          name: 'Other',
          slug: `other-${randomUUIDv7()}`,
          createdAt: new Date(),
        })
        .returning({ id: organization.id })
      const id = randomUUIDv7()
      await app.db.insert(server).values({
        id,
        organizationId: other!.id,
        name: 'Theirs',
        host: `theirs-${id}.example.com`,
        port: 27_015,
        password: app.encrypter.encrypt('pw', id),
        enabled: false,
      })
      const res = await call(app, admin, 'POST', '/api/schedules', {
        name: 'x',
        action: 'respawn_loot',
        pattern: YEARLY,
        serverIds: [id],
      })
      expect(res.statusCode).toBe(404)
      expect(res.json().code).toBe('SERVER_NOT_FOUND')
    })
  })

  describe('roles', () => {
    it('lets only the owner manage shutdown schedules', async () => {
      const shutdown = { action: 'shutdown', params: {} }
      const denied = await call(app, admin, 'POST', '/api/schedules', {
        name: 'Stop',
        pattern: YEARLY,
        ...shutdown,
      })
      expect(denied.statusCode).toBe(403)

      const { id } = await make(owner, { name: 'Stop', ...shutdown })
      expect(
        (await call(app, admin, 'PATCH', `/api/schedules/${id}`, { name: 'x' }))
          .statusCode
      ).toBe(403)
      expect(
        (await call(app, admin, 'DELETE', `/api/schedules/${id}`)).statusCode
      ).toBe(403)

      const ok = await make(admin, { name: 'Notice' })
      const into = await call(app, admin, 'PATCH', `/api/schedules/${ok.id}`, {
        action: 'shutdown',
        params: {},
      })
      expect(into.statusCode).toBe(403)

      expect(
        (
          await call(app, owner, 'PATCH', `/api/schedules/${ok.id}`, {
            action: 'shutdown',
            params: {},
          })
        ).statusCode
      ).toBe(200)
      const out = await call(app, admin, 'PATCH', `/api/schedules/${ok.id}`, {
        action: 'announce',
        params: { message: 'x' },
      })
      expect(out.statusCode).toBe(403)
      expect(
        (await call(app, owner, 'DELETE', `/api/schedules/${id}`)).statusCode
      ).toBe(200)
    })

    it('asks each action for the permission of its route', async () => {
      for (const { action, params } of ACTIONS) {
        const body = { name: 'Perm', action, params, pattern: YEARLY }
        const asAdmin = await call(app, admin, 'POST', '/api/schedules', body)
        expect(asAdmin.statusCode, action).toBe(
          action === 'shutdown' ? 403 : 201
        )
        const asMember = await call(app, member, 'POST', '/api/schedules', body)
        expect(asMember.statusCode, action).toBe(403)
        const asOwner = await call(app, owner, 'POST', '/api/schedules', body)
        expect(asOwner.statusCode, action).toBe(201)
      }
    })

    it('keeps the owner-only server level out of an admin schedule', async () => {
      const level = { steamId: STEAM_ID, permission: 'server' }
      const body = { name: 'Level', action: 'set_admin', pattern: YEARLY }
      const denied = await call(app, admin, 'POST', '/api/schedules', {
        ...body,
        params: level,
      })
      expect(denied.statusCode).toBe(403)
      expect(denied.json().code).toBe('PERMISSION_DENIED')

      const ok = await make(admin, {
        ...body,
        params: { ...level, permission: 'admin' },
      })
      const into = await call(app, admin, 'PATCH', `/api/schedules/${ok.id}`, {
        action: 'set_admin',
        params: level,
      })
      expect(into.statusCode).toBe(403)

      const owned = await call(app, owner, 'POST', '/api/schedules', {
        ...body,
        params: level,
      })
      expect(owned.statusCode).toBe(201)
    })

    it('keeps a member out', async () => {
      const { id } = await make(admin, { name: 'Readable' })
      expect(
        (await call(app, member, 'GET', '/api/schedules')).statusCode
      ).toBe(403)
      expect(
        (await call(app, member, 'GET', `/api/schedules/${id}`)).statusCode
      ).toBe(403)
      const create = await call(app, member, 'POST', '/api/schedules', {
        name: 'x',
        action: 'respawn_loot',
        pattern: YEARLY,
      })
      expect(create.statusCode).toBe(403)
      expect(
        (
          await call(app, member, 'PATCH', `/api/schedules/${id}`, {
            name: 'x',
          })
        ).statusCode
      ).toBe(403)
      expect(
        (await call(app, member, 'DELETE', `/api/schedules/${id}`)).statusCode
      ).toBe(403)
    })
  })

  describe('job schedulers', () => {
    it('keeps BullMQ in step with create, update, disable and delete', async () => {
      const { id } = await make(admin, { name: 'Synced', tz: 'UTC' })
      expect(await schedulerKeys()).toContain(id)
      const created = (await queue.getJobSchedulers(0, -1)).find((s) => {
        return s.key === id
      })
      expect(created).toMatchObject({
        pattern: YEARLY,
        tz: 'UTC',
        template: { data: { scheduleId: id } },
      })

      await call(app, admin, 'PATCH', `/api/schedules/${id}`, {
        pattern: null,
        tz: null,
        everyMs: 3_600_000,
        enabled: true,
      })
      const updated = (await queue.getJobSchedulers(0, -1)).find((s) => {
        return s.key === id
      })
      expect(updated).toMatchObject({ every: 3_600_000 })
      expect(updated?.pattern).toBeUndefined()

      await call(app, admin, 'PATCH', `/api/schedules/${id}`, {
        enabled: false,
      })
      expect(await schedulerKeys()).not.toContain(id)

      await call(app, admin, 'PATCH', `/api/schedules/${id}`, { enabled: true })
      expect(await schedulerKeys()).toContain(id)
      await call(app, admin, 'DELETE', `/api/schedules/${id}`)
      expect(await schedulerKeys()).not.toContain(id)
    })

    it('reports the next run for cron, every and one-off schedules', async () => {
      const nextOf = async (id: string) => {
        const res = await call(app, owner, 'GET', `/api/schedules/${id}`)
        return res.json().nextRunAt as string | null
      }
      const hour = Date.now() + 3_600_000
      const cron = await make(owner, { name: 'Next cron', tz: 'UTC' })
      const every = await make(owner, {
        name: 'Next every',
        pattern: undefined,
        everyMs: 3_600_000,
      })
      const runAt = new Date(hour).toISOString()
      const once = await make(owner, {
        name: 'Next once',
        pattern: undefined,
        runAt,
      })

      const next = new Date(
        Date.UTC(new Date().getUTCFullYear() + 1, 0, 1)
      ).toISOString()
      const thisYear = new Date(
        Date.UTC(new Date().getUTCFullYear(), 0, 1)
      ).toISOString()
      expect([next, thisYear]).toContain(await nextOf(cron.id))
      expect(Date.parse((await nextOf(every.id))!)).toBeGreaterThan(Date.now())
      expect(Date.parse((await nextOf(every.id))!)).toBeLessThanOrEqual(
        Date.now() + 3_600_000
      )
      expect(await nextOf(once.id)).toBe(runAt)

      const list = await call(app, owner, 'GET', '/api/schedules?limit=100')
      const byId = new Map<string, string | null>(
        list.json().items.map((item: { id: string; nextRunAt: string }) => {
          return [item.id, item.nextRunAt]
        })
      )
      expect(byId.get(once.id)).toBe(runAt)
      expect(byId.get(cron.id)).toBe(await nextOf(cron.id))

      await call(app, owner, 'PATCH', `/api/schedules/${cron.id}`, {
        enabled: false,
      })
      expect(await nextOf(cron.id)).toBeNull()
      await call(app, owner, 'PATCH', `/api/schedules/${cron.id}`, {
        enabled: true,
      })
      expect(await nextOf(cron.id)).not.toBeNull()
    })

    it('repairs BullMQ from the table on boot', async () => {
      const missing = randomUUIDv7()
      const disabled = randomUUIDv7()
      const base = {
        organizationId,
        action: 'respawn_loot' as const,
        params: {},
        pattern: YEARLY,
      }
      await app.db.insert(schedule).values([
        { ...base, id: missing, name: 'Missing' },
        { ...base, id: disabled, name: 'Disabled', enabled: false },
      ])
      await queue.upsertJobScheduler(disabled, { pattern: YEARLY })
      await queue.upsertJobScheduler('stale-scheduler', { pattern: YEARLY })

      const booted = await bootApp({ createRcon: stubs.createRcon })
      await booted.close()
      const keys = await schedulerKeys()
      expect(keys).toContain(missing)
      expect(keys).not.toContain(disabled)
      expect(keys).not.toContain('stale-scheduler')
    })
  })

  describe('running', () => {
    it.each(ACTIONS)(
      'sends $cmd to every online server and audits each',
      async ({ action, params, cmd, data, audit, steamId }) => {
        const first = await makeServer()
        const second = await makeServer()
        const offline = await makeServer(false)
        if (PLAYER_ACTIONS.has(action)) {
          for (const { id: serverId } of [first, second, offline]) {
            await join(serverId)
          }
        }
        const { id } = await make(owner, {
          name: `Run ${action}`,
          action,
          params,
          // the stubs from other tests are not in the list
          serverIds: [first.id, second.id, offline.id],
        })
        await run(id)

        for (const { stub } of [first, second]) {
          expect(commands(stub, cmd)).toEqual([{ cmd, data }])
        }
        expect(commands(offline.stub, cmd)).toHaveLength(0)

        for (const { id: serverId } of [first, second]) {
          const [row] = await audits(serverId, audit)
          expect(row).toMatchObject({
            organizationId,
            actorType: 'schedule',
            actorId: id,
            actorLabel: `Run ${action}`,
            target: steamId ?? null,
            channel: null,
          })
        }
        expect(await audits(offline.id, audit)).toHaveLength(0)
      }
    )

    it('runs a player action only where the player is in the game', async () => {
      const here = await makeServer()
      const elsewhere = await makeServer()
      await join(here.id)
      const { id } = await make(owner, {
        name: 'Nudge',
        action: 'message_player',
        params: { steamId: STEAM_ID, message: 'hi' },
        serverIds: [here.id, elsewhere.id],
      })
      await run(id)
      expect(commands(here.stub, 'privatemessage')).toHaveLength(1)
      expect(commands(elsewhere.stub, 'privatemessage')).toHaveLength(0)
      expect(await audits(here.id, 'player.message')).toHaveLength(1)
      expect(await audits(elsewhere.id, 'player.message')).toHaveLength(0)
    })

    it('skips a player action when the player is offline everywhere', async () => {
      const { id: serverId, stub } = await makeServer()
      await app.db.insert(playerSession).values({
        serverId,
        steamId: OTHER_STEAM_ID,
        joinedAt: new Date(Date.now() - 60_000),
        leftAt: new Date(),
        name: 'Gone',
      })
      const { id } = await make(owner, {
        name: 'Missing',
        action: 'kick_player',
        params: { steamId: OTHER_STEAM_ID },
        serverIds: [serverId],
      })
      const errors = vi.spyOn(app.log, 'error')
      await run(id)
      expect(commands(stub, 'kick')).toHaveLength(0)
      expect(await audits(serverId, 'player.kick')).toHaveLength(0)
      expect(errors).not.toHaveBeenCalledWith(
        expect.anything(),
        'scheduled action failed'
      )
      errors.mockRestore()
    })

    it('runs on every server of the community when none are listed', async () => {
      const first = await makeServer()
      const second = await makeServer()
      const { id } = await make(owner, {
        name: 'Everywhere',
        action: 'announce',
        params: { message: 'all' },
      })
      await run(id)
      expect(commands(first.stub, 'announce')).toHaveLength(1)
      expect(commands(second.stub, 'announce')).toHaveLength(1)
    })

    it('keeps going when one server rejects the command', async () => {
      const bad = await makeServer()
      const good = await makeServer()
      bad.stub.handlers.set('announce', () => {
        throw new Error('rejected')
      })
      const { id } = await make(owner, {
        name: 'Partial',
        params: { message: 'x' },
        serverIds: [bad.id, good.id],
      })
      const errors = vi.spyOn(app.log, 'error')
      await run(id)
      expect(errors).toHaveBeenCalledWith(
        expect.objectContaining({ serverId: bad.id }),
        'scheduled action failed'
      )
      errors.mockRestore()
      expect(commands(good.stub, 'announce')).toHaveLength(1)
      expect(await audits(good.id, 'server.announce')).toHaveLength(1)
      expect(await audits(bad.id, 'server.announce')).toHaveLength(0)
    })

    it('logs the offline server a run skips', async () => {
      const offline = await makeServer(false)
      const { id } = await make(owner, {
        name: 'Skipped',
        serverIds: [offline.id],
      })
      const infos = vi.spyOn(app.log, 'info')
      await run(id)
      expect(infos).toHaveBeenCalledWith(
        { scheduleId: id, serverId: offline.id },
        'scheduled run skipped an offline server'
      )
      infos.mockRestore()
    })

    it('logs a failed audit insert apart from the command that ran', async () => {
      const { id: serverId, stub } = await makeServer()
      const { id } = await make(owner, { name: 'Audit', serverIds: [serverId] })
      const failAudit = (record: { topic: string }) => {
        if (record.topic === 'panel_audit') throw new Error('audit down')
      }
      app.live.on('record', failAudit)
      const errors = vi.spyOn(app.log, 'error')
      await run(id)
      app.live.off('record', failAudit)
      const messages = errors.mock.calls.map(([, message]) => {
        return message
      })
      errors.mockRestore()
      expect(commands(stub, 'announce')).toHaveLength(1)
      expect(messages).toContain('scheduled action audit failed')
      expect(messages).not.toContain('scheduled action failed')
    })

    it('skips a disabled or deleted schedule', async () => {
      const { id: serverId, stub } = await makeServer()
      const { id } = await make(owner, {
        name: 'Off',
        enabled: false,
        serverIds: [serverId],
      })
      await run(id)
      await call(app, owner, 'DELETE', `/api/schedules/${id}`)
      await run(id)
      expect(commands(stub, 'announce')).toHaveLength(0)
    })

    it('redacts a secret setting in the audit row', async () => {
      const { id: serverId } = await makeServer()
      const { id } = await make(owner, {
        name: 'Password',
        action: 'update_settings',
        params: { setting: 'Password', value: 'hunter2' },
        serverIds: [serverId],
      })
      await run(id)
      const [row] = await audits(serverId, 'server.update_settings')
      expect(row?.details).toEqual({ Password: '[redacted]' })
    })

    // the interval minimum is a route rule, so the rows go in directly
    const everySchedule = async (serverId: string, everyMs: number) => {
      const [row] = await app.db
        .insert(schedule)
        .values({
          organizationId,
          name: `Every ${everyMs}`,
          action: 'announce',
          params: { message: 'tick' },
          serverIds: [serverId],
          everyMs,
        })
        .returning()
      await app.schedules.sync(row!)
      return row!
    }

    it('runs an every schedule after its interval, not on save', async () => {
      const { id: serverId, stub } = await makeServer()
      await everySchedule(serverId, 1500)
      await sleep(300)
      expect(commands(stub, 'announce')).toHaveLength(0)
      await vi.waitFor(
        () => {
          expect(commands(stub, 'announce')).toEqual([
            { cmd: 'announce', data: { message: 'tick' } },
          ])
        },
        { timeout: 4000 }
      )
    })

    it('does not run an every schedule again when it is synced again', async () => {
      const { id: serverId, stub } = await makeServer()
      const row = await everySchedule(serverId, 5000)
      await app.schedules.sync(row)
      await sleep(300)
      await app.schedules.sync(row)
      await sleep(300)
      expect(commands(stub, 'announce')).toHaveLength(0)
    })

    it('keeps the interval grid of the last save across syncs and boots', async () => {
      const { id: serverId, stub } = await makeServer()
      const savedAt = Date.now() - 12_000
      const [row] = await app.db
        .insert(schedule)
        .values({
          organizationId,
          name: 'Grid',
          action: 'announce',
          params: { message: 'tick' },
          serverIds: [serverId],
          everyMs: 5000,
          updatedAt: new Date(savedAt),
        })
        .returning()
      const next = async () => {
        const found = (await queue.getJobSchedulers(0, -1)).find((s) => {
          return s.key === row!.id
        })
        return found?.next
      }
      // two intervals have passed since the save, so the next slot is the third
      const expected = row!.updatedAt.getTime() + 15_000

      await app.schedules.sync(row!)
      expect(await next()).toBe(expected)
      await sleep(300)
      await app.schedules.sync(row!)
      expect(await next()).toBe(expected)

      // a scheduler lost from Redis comes back on the same grid
      await app.schedules.remove(row!.id)
      await app.schedules.sync(row!)
      expect(await next()).toBe(expected)
      // the past start date fires nothing at once
      expect(commands(stub, 'announce')).toHaveLength(0)
      await app.schedules.remove(row!.id)
    })

    it('runs a one-off once and leaves it disabled', async () => {
      const { id: serverId, stub } = await makeServer()
      const runAt = new Date(Date.now() + 1500).toISOString()
      const { id } = await make(owner, {
        name: 'Once',
        pattern: undefined,
        runAt,
        serverIds: [serverId],
      })
      const got = await call(app, owner, 'GET', `/api/schedules/${id}`)
      expect(got.json()).toMatchObject({
        runAt,
        pattern: null,
        everyMs: null,
      })
      expect(await schedulerKeys()).toContain(id)
      expect(commands(stub, 'announce')).toHaveLength(0)

      await vi.waitFor(
        () => {
          expect(commands(stub, 'announce')).toHaveLength(1)
        },
        { timeout: 5000 }
      )
      await vi.waitFor(async () => {
        const [row] = await app.db
          .select()
          .from(schedule)
          .where(eq(schedule.id, id))
        expect(row?.enabled).toBe(false)
        expect(await schedulerKeys()).not.toContain(id)
      })
      expect(commands(stub, 'announce')).toHaveLength(1)
      const done = await call(app, owner, 'GET', `/api/schedules/${id}`)
      expect(done.json().nextRunAt).toBeNull()
    })

    const oneOff = async (serverId: string, runAt: Date) => {
      const [row] = await app.db
        .insert(schedule)
        .values({
          organizationId,
          name: 'Past once',
          action: 'announce',
          params: { message: 'late' },
          serverIds: [serverId],
          runAt,
        })
        .returning()
      return row!
    }

    const enabled = async (id: string) => {
      const [row] = await app.db
        .select()
        .from(schedule)
        .where(eq(schedule.id, id))
      return row?.enabled
    }

    it('drops a one-off that is more than a minute late and disables it', async () => {
      const { id: serverId, stub } = await makeServer()
      const row = await oneOff(serverId, new Date(Date.now() - 120_000))
      await run(row.id)
      expect(commands(stub, 'announce')).toHaveLength(0)
      expect(await enabled(row.id)).toBe(false)
    })

    it('runs a one-off that is a little late', async () => {
      const { id: serverId, stub } = await makeServer()
      const row = await oneOff(serverId, new Date(Date.now() - 30_000))
      await run(row.id)
      expect(commands(stub, 'announce')).toHaveLength(1)
      expect(await enabled(row.id)).toBe(false)
    })

    it('drops a run that is more than a minute late', async () => {
      const { id: serverId, stub } = await makeServer()
      const { id } = await make(owner, {
        name: 'Missed',
        serverIds: [serverId],
      })
      await run(id, Date.now() - 120_000)
      expect(commands(stub, 'announce')).toHaveLength(0)
      await run(id, Date.now() - 30_000)
      expect(commands(stub, 'announce')).toHaveLength(1)
    })
  })
})
