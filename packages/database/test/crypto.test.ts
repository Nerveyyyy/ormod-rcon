import { randomBytes } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { createEncrypter, loadMasterKeyFromEnv } from '../src/crypto.js'

const key = randomBytes(32)
const ROW = 'server-1'

const flip = (b64: string): string => {
  const buf = Buffer.from(b64, 'base64')
  buf[0] = (buf[0] ?? 0) ^ 1
  return buf.toString('base64')
}

describe('SecretEncrypter', () => {
  it('round-trips secrets', () => {
    const enc = createEncrypter(key)
    const ct = enc.encrypt('totp-seed', ROW)
    expect(ct).not.toBe('totp-seed')
    expect(enc.decrypt(ct, ROW)).toBe('totp-seed')
  })

  it('prefixes the ciphertext with a key id', () => {
    const enc = createEncrypter(key)
    expect(enc.encrypt('x', ROW)).toMatch(/^[0-9a-f]{8}:/)
  })

  it('rejects a wrong-length master key', () => {
    expect(() => {
      loadMasterKeyFromEnv(randomBytes(16).toString('base64'))
    }).toThrow(/32 bytes/)
    expect(() => {
      return createEncrypter(randomBytes(16))
    }).toThrow(/32 bytes/)
  })

  it('loads a valid base64 key', () => {
    const loaded = loadMasterKeyFromEnv(randomBytes(32).toString('base64'))
    expect(loaded.length).toBe(32)
  })

  it('fails with the wrong key', () => {
    const ct = createEncrypter(key).encrypt('secret', ROW)
    const other = createEncrypter(randomBytes(32))
    expect(() => {
      return other.decrypt(ct, ROW)
    }).toThrow(/no key for/)
  })

  it('fails when the key id is unknown', () => {
    const enc = createEncrypter(key)
    const ct = enc.encrypt('secret', ROW)
    const forged = `ffffffff${ct.slice(ct.indexOf(':'))}`
    expect(() => {
      return enc.decrypt(forged, ROW)
    }).toThrow(/no key for/)
  })

  it.each([
    ['no parts', ''],
    ['two parts', 'abcd1234:AAAA'],
    ['four parts', 'abcd1234:AAAA:AAAA:AAAA'],
  ])('rejects malformed input: %s', (_name, input) => {
    expect(() => {
      return createEncrypter(key).decrypt(input, ROW)
    }).toThrow(/malformed/)
  })

  it('rejects bad base64, a short nonce and a short payload', () => {
    const enc = createEncrypter(key)
    const [id = '', nonce = '', payload = ''] = enc
      .encrypt('secret', ROW)
      .split(':')
    expect(() => {
      return enc.decrypt(`${id}:!!!:${payload}`, ROW)
    }).toThrow(/bad nonce/)
    expect(() => {
      return enc.decrypt(`${id}:AAAA:${payload}`, ROW)
    }).toThrow(/bad nonce/)
    expect(() => {
      return enc.decrypt(`${id}:${nonce}:AAAA`, ROW)
    }).toThrow(/payload too short/)
    expect(() => {
      return enc.decrypt(`${id}:${nonce}:!!!`, ROW)
    }).toThrow(/too short/)
  })

  it('never reuses a nonce', () => {
    const enc = createEncrypter(key)
    const nonces = new Set<string>()
    for (let i = 0; i < 2000; i++) {
      nonces.add(enc.encrypt('same', ROW).split(':')[1] ?? '')
    }
    expect(nonces.size).toBe(2000)
  })

  it.each([
    ['nonce', 1],
    ['ciphertext', 2],
  ])('fails when the %s is tampered', (_name, index) => {
    const enc = createEncrypter(key)
    const parts = enc.encrypt('secret', ROW).split(':')
    parts[index] = flip(parts[index] ?? '')
    expect(() => {
      return enc.decrypt(parts.join(':'), ROW)
    }).toThrow()
  })

  it('fails when the tag is tampered', () => {
    const enc = createEncrypter(key)
    const parts = enc.encrypt('secret', ROW).split(':')
    const payload = Buffer.from(parts[2] ?? '', 'base64')
    payload[payload.length - 1] = (payload.at(-1) ?? 0) ^ 1
    parts[2] = payload.toString('base64')
    expect(() => {
      return enc.decrypt(parts.join(':'), ROW)
    }).toThrow()
  })

  it('fails when a ciphertext is moved to another row', () => {
    const enc = createEncrypter(key)
    const ct = enc.encrypt('secret', 'server-1')
    expect(() => {
      return enc.decrypt(ct, 'server-2')
    }).toThrow()
  })
})
