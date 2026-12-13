import { afterEach, describe, expect, it, vi } from 'vitest'
import { listen } from '@/features/servers/use-server-stream'

class FakeSource {
  static all: FakeSource[] = []
  closed = false
  listeners = new Map<string, () => void>()

  constructor() {
    FakeSource.all.push(this)
  }

  addEventListener(event: string, handler: () => void): void {
    this.listeners.set(event, handler)
  }

  close(): void {
    this.closed = true
  }
}

const setHidden = (hidden: boolean): void => {
  Object.defineProperty(document, 'hidden', {
    configurable: true,
    get: () => {
      return hidden
    },
  })
  document.dispatchEvent(new Event('visibilitychange'))
}

describe('listen', () => {
  afterEach(() => {
    FakeSource.all = []
    setHidden(false)
    vi.unstubAllGlobals()
  })

  it('closes while the tab is hidden and refetches when it reopens', () => {
    vi.stubGlobal('EventSource', FakeSource)
    const onReconnect = vi.fn()
    const stop = listen('/x', {}, onReconnect)
    FakeSource.all[0]?.listeners.get('open')?.()
    expect(onReconnect).not.toHaveBeenCalled()

    setHidden(true)
    expect(FakeSource.all[0]?.closed).toBe(true)

    setHidden(false)
    expect(FakeSource.all).toHaveLength(2)
    FakeSource.all[1]?.listeners.get('open')?.()
    expect(onReconnect).toHaveBeenCalledOnce()

    stop()
    expect(FakeSource.all[1]?.closed).toBe(true)
  })
})
