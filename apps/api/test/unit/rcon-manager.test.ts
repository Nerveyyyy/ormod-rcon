import type { FastifyBaseLogger } from 'fastify'
import { describe, expect, it, vi } from 'vitest'
import { RconManager } from '../../src/plugins/app/rcon.js'
import { stubFactory } from '../helpers/stub-rcon.js'

const FRAMES = { name: 'server.frames', start: 1_000, cpu: 1, frames: [8333] }

const setup = () => {
  const call = vi.fn().mockRejectedValue(new Error('redis is down'))
  const log = { warn: vi.fn(), info: vi.fn(), error: vi.fn() }
  const stubs = stubFactory()
  const manager = new RconManager({
    db: {} as never,
    redis: { call } as never,
    encrypter: { decrypt: () => 'secret' } as never,
    log: log as unknown as FastifyBaseLogger,
    createRcon: stubs.createRcon,
    infoIntervalMs: 60_000,
    retention: { rawHours: 6, fineHours: 24 },
  })
  manager.add({
    id: 'server-1',
    host: 'unit.example.com',
    port: 27_015,
    password: 'encrypted',
    secure: false,
    enabled: true,
    reportedName: null,
    reportedVersion: null,
    maxPlayers: null,
  } as never)
  return { call, log, manager, stub: stubs.latest('unit.example.com')! }
}

const flush = () => new Promise((resolve) => setImmediate(resolve))

describe('rcon manager redis writes', () => {
  it('warns once while frame writes fail, then logs one recovery', async () => {
    const { call, log, manager, stub } = setup()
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
