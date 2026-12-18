import { randomUUIDv7 } from 'node:crypto'
import { organization, player, playerSession, server } from '@ormod/database'
import type { FastifyInstance } from 'fastify'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import {
  call,
  createAccount,
  signIn,
  startApp,
  TEST_PASSWORD,
} from '../helpers/integration.js'
import { stubFactory } from '../helpers/stub-rcon.js'

const ALEX = '76561198000000001'
const BO = '76561198000000002'
const CY = '76561198000000003'

const entry = (steamId: string, displayName: string, ready: boolean) => {
  return {
    steamId,
    displayName,
    ip: '1.2.3.4',
    location: { x: 1, y: 2, z: 3 },
    look: { x: 0, y: 0, z: 1 },
    vehicleId: 0,
    ready,
  }
}

describe('/api/servers/:serverId/players', () => {
  let app: FastifyInstance
  let cookie = ''
  let serverId = ''
  const stubs = stubFactory()

  beforeAll(async () => {
    app = (
      await startApp(
        {},
        {
          createRcon: stubs.createRcon,
          infoIntervalMs: 60_000,
          playersIntervalMs: 40,
        }
      )
    ).app
    await createAccount(app, {
      email: 'owner@example.com',
      password: TEST_PASSWORD,
      role: 'owner',
    })
    cookie = (await signIn(app, 'owner@example.com', TEST_PASSWORD)).cookie
    const [org] = await app.db.select().from(organization)
    serverId = randomUUIDv7()
    const [row] = await app.db
      .insert(server)
      .values({
        id: serverId,
        organizationId: org!.id,
        name: 'Joining',
        host: 'joining.example.com',
        port: 27_015,
        password: app.encrypter.encrypt('secret', serverId),
        enabled: false,
      })
      .returning()
    await app.db.insert(player).values({
      organizationId: org!.id,
      steamId: BO,
      name: 'Bo',
      firstSeenAt: new Date(),
      lastSeenAt: new Date(),
    })
    await app.db.insert(playerSession).values({
      serverId,
      steamId: ALEX,
      name: 'Alex',
      ip: '1.2.3.4',
      joinedAt: new Date(),
    })
    await app.rcon.create({ ...row!, enabled: true })
    const stub = stubs.latest('joining.example.com')!
    stub.handlers.set('getplayers', () => {
      return {
        players: [
          entry(ALEX, 'Alex', true),
          entry(BO, 'Bo', false),
          entry(CY, 'Cy', false),
          entry('0', '', false),
        ],
      }
    })
    stub.becomeReady()
    await vi.waitFor(() => {
      expect(app.rcon.joining(serverId)).toHaveLength(2)
    })
  })

  afterAll(async () => {
    await app?.close()
  })

  it('lists players still loading after the ones in game', async () => {
    const res = await call(
      app,
      cookie,
      'GET',
      `/api/servers/${serverId}/players`
    )
    expect(res.statusCode).toBe(200)
    const { items } = res.json()
    expect(items).toMatchObject([
      { steamId: ALEX, name: 'Alex', joining: false },
      { steamId: BO, name: 'Bo', ip: null, joining: true },
      { steamId: CY, name: CY, ip: null, joining: true },
    ])
  })
})
