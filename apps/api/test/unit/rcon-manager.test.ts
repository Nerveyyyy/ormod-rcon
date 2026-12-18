import { setTimeout as sleep } from 'node:timers/promises'
import type { FastifyBaseLogger } from 'fastify'
import { describe, expect, it, vi } from 'vitest'
import type { RconHandlers } from '#rcon/manager.js'
import { noHandlers, RconManager } from '#rcon/manager.js'
import { stubFactory } from '../helpers/stub-rcon.js'

const FRAMES = { name: 'server.frames', start: 1_000, cpu: 1, frames: [8333] }

const setup = (
  handlers: Partial<RconHandlers> = {},
  playersIntervalMs = 60_000
) => {
  const call = vi.fn().mockRejectedValue(new Error('redis is down'))
  const log = { warn: vi.fn(), info: vi.fn(), error: vi.fn() }
  const stubs = stubFactory()
  const manager = new RconManager({
    db: {
      select: () => {
        return {
          from: () => {
            return {
              where: () => {
                return []
              },
            }
          },
        }
      },
    } as never,
    redis: { call } as never,
    encrypter: {
      decrypt: () => {
        return 'secret'
      },
    } as never,
    log: log as unknown as FastifyBaseLogger,
    createRcon: stubs.createRcon,
    infoIntervalMs: 60_000,
    playersIntervalMs,
    retention: { rawHours: 6, fineHours: 24 },
    handlers: { ...noHandlers, ...handlers },
  })
  const addServer = (id: string) => {
    manager.add({
      id,
      organizationId: 'org-1',
      host: `${id}.example.com`,
      port: 27_015,
      password: 'encrypted',
      secure: false,
      enabled: true,
      reportedName: null,
      reportedVersion: null,
      maxPlayers: null,
    } as never)
    return stubs.latest(`${id}.example.com`)!
  }
  return { call, log, manager, addServer }
}

const flush = () => {
  return new Promise((resolve) => {
    return setImmediate(resolve)
  })
}

describe('RconManager', () => {
  describe('redis writes', () => {
    it('warns once while frame writes fail, then logs one recovery', async () => {
      const { call, log, manager, addServer } = setup()
      const stub = addServer('server-1')
      stub.gameEvent(FRAMES)
      stub.gameEvent(FRAMES)
      stub.gameEvent(FRAMES)
      await flush()
      expect(log.warn).toHaveBeenCalledTimes(1)
      expect(log.info).not.toHaveBeenCalled()

      call.mockResolvedValue([])
      stub.gameEvent(FRAMES)
      stub.gameEvent(FRAMES)
      await flush()
      expect(log.warn).toHaveBeenCalledTimes(1)
      expect(log.info).toHaveBeenCalledTimes(1)
      manager.close()
    })
  })

  describe('handlers', () => {
    it('passes the server context and event details to onEvent', async () => {
      const onEvent = vi.fn()
      const { manager, addServer } = setup({ onEvent })
      addServer('server-1').gameEvent({ name: 'player.join' }, 'abc')
      await flush()
      expect(onEvent).toHaveBeenCalledWith(
        expect.objectContaining({
          serverId: 'server-1',
          organizationId: 'org-1',
        }),
        { name: 'player.join' },
        expect.any(String),
        'abc'
      )
      manager.close()
    })

    it('logs a failing handler and keeps delivering later events', async () => {
      const unhandled = vi.fn()
      process.on('unhandledRejection', unhandled)
      const onEvent = vi
        .fn()
        .mockRejectedValueOnce(new Error('postgres is down'))
      const { log, manager, addServer } = setup({ onEvent })
      const stub = addServer('server-1')
      stub.gameEvent({ name: 'player.join' })
      stub.gameEvent({ name: 'player.leave' })
      await flush()
      process.off('unhandledRejection', unhandled)

      expect(onEvent).toHaveBeenCalledTimes(2)
      expect(log.error).toHaveBeenCalledWith(
        expect.objectContaining({ serverId: 'server-1', what: 'player.join' }),
        expect.any(String)
      )
      expect(unhandled).not.toHaveBeenCalled()
      manager.close()
    })

    it('runs one server in order without blocking another', async () => {
      const started: string[] = []
      let finishFirst = () => {}
      const onEvent = vi.fn(
        async (ctx: { serverId: string }, event: { name: string }) => {
          const serverId = ctx.serverId
          started.push(`${serverId}:${event.name}`)
          if (serverId === 'server-1' && event.name === 'first') {
            await new Promise<void>((resolve) => {
              finishFirst = resolve
            })
          }
        }
      )
      const { manager, addServer } = setup({ onEvent })
      const one = addServer('server-1')
      const two = addServer('server-2')

      one.gameEvent({ name: 'first' })
      one.gameEvent({ name: 'second' })
      two.gameEvent({ name: 'first' })
      await flush()
      expect(started).toEqual(['server-1:first', 'server-2:first'])

      finishFirst()
      await flush()
      expect(started).toEqual([
        'server-1:first',
        'server-2:first',
        'server-1:second',
      ])
      manager.close()
    })
  })

  describe('players poll', () => {
    const PLAYER = {
      steamId: '76561198000000001',
      displayName: 'Alex',
      ip: '1.2.3.4',
      location: { x: 1, y: 2, z: 3 },
      ready: true,
    }

    it('stops polling after a disconnect', async () => {
      const onPlayers = vi.fn()
      const { manager, addServer } = setup({ onPlayers }, 10)
      const stub = addServer('server-1')
      stub.handlers.set('getplayers', () => {
        return { players: [PLAYER] }
      })
      stub.becomeReady()
      await vi.waitFor(() => {
        expect(onPlayers).toHaveBeenCalled()
      })
      stub.drop()
      const polls = () => {
        return stub.sent.filter((sent) => {
          return sent.cmd === 'getplayers'
        }).length
      }
      const after = polls()
      await sleep(60)
      expect(polls()).toBe(after)
      manager.close()
    })

    it('tracks players still loading from their first poll', async () => {
      const LOADING = { ...PLAYER, steamId: '76561198000000002', ready: false }
      const onPlayers = vi.fn()
      const { manager, addServer } = setup({ onPlayers }, 10)
      const stub = addServer('server-1')
      let players: object[] = [PLAYER, LOADING, { ...LOADING, steamId: '0' }]
      stub.handlers.set('getplayers', () => {
        return { players }
      })
      stub.becomeReady()
      await vi.waitFor(() => {
        expect(manager.joining('server-1')).toHaveLength(1)
      })
      const [first] = manager.joining('server-1')
      expect(first?.steamId).toBe(LOADING.steamId)

      const polls = onPlayers.mock.calls.length
      await vi.waitFor(() => {
        expect(onPlayers.mock.calls.length).toBeGreaterThan(polls + 1)
      })
      expect(manager.joining('server-1')[0]?.since).toEqual(first?.since)

      players = [PLAYER, { ...LOADING, ready: true }]
      await vi.waitFor(() => {
        expect(manager.joining('server-1')).toHaveLength(0)
      })

      players = [LOADING]
      await vi.waitFor(() => {
        expect(manager.joining('server-1')).toHaveLength(1)
      })
      stub.drop()
      expect(manager.joining('server-1')).toHaveLength(0)
      manager.close()
    })

    it('drops the result of a client that was replaced', async () => {
      const onPlayers = vi.fn()
      const { manager, addServer } = setup({ onPlayers }, 10)
      const old = addServer('server-1')
      let release = () => {}
      old.handlers.set('getplayers', () => {
        return new Promise((resolve) => {
          release = () => {
            resolve({ players: [PLAYER] })
          }
        })
      })
      old.becomeReady()
      await vi.waitFor(() => {
        expect(
          old.sent.some((sent) => {
            return sent.cmd === 'getplayers'
          })
        ).toBe(true)
      })
      addServer('server-1')
      release()
      await sleep(30)
      expect(onPlayers).not.toHaveBeenCalled()
      manager.close()
    })
  })

  describe('frames', () => {
    it('does not pass server.frames to onEvent', async () => {
      const onEvent = vi.fn()
      const { call, manager, addServer } = setup({ onEvent })
      call.mockResolvedValue([])
      addServer('server-1').gameEvent(FRAMES)
      await flush()
      expect(call).toHaveBeenCalled()
      expect(onEvent).not.toHaveBeenCalled()
      manager.close()
    })
  })
})
