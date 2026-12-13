import { describe, expect, it } from 'vitest'
import { onlineServersLabel } from '@/features/players/online-servers'

const servers = [
  { id: 'a', name: 'Alpha' },
  { id: 'b', name: 'Beta' },
]

describe('onlineServersLabel', () => {
  it('returns null with no known server', () => {
    expect(onlineServersLabel([], servers)).toBeNull()
    expect(onlineServersLabel(['x'], servers)).toBeNull()
  })

  it('names a single server', () => {
    expect(onlineServersLabel(['b'], servers)).toEqual({
      text: 'Beta',
      title: 'Beta',
    })
  })

  it('counts several servers and lists the names', () => {
    const label = onlineServersLabel(['a', 'b'], servers)
    expect(label?.text).toBe('2 servers')
    expect(label?.title).toBe('Alpha\nBeta')
  })
})
