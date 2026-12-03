import { expect, it } from 'vitest'
import { Rcon } from '../src/index.js'

declare module '../src/index.js' {
  interface Events {
    'player.revive': { name: 'player.revive'; steamId: string }
  }
}

it('accepts merged event types', () => {
  const rcon = new Rcon({ host: 'h', port: 1, password: 'p' })
  rcon.on('player.revive', (e) => {
    const id: string = e.steamId
    return id
  })
  expect(rcon.listenerCount('player.revive')).toBe(1)
})
