import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
} from 'node:crypto'

export interface SecretEncrypter {
  encrypt(plaintext: string, aad: string): string
  decrypt(ciphertext: string, aad: string): string
}

const ALGO = 'aes-256-gcm'
const KEY_LEN_BYTES = 32
const NONCE_LEN_BYTES = 12
const TAG_LEN_BYTES = 16

const keyIdOf = (key: Buffer): string => {
  return createHash('sha256').update(key).digest('hex').slice(0, 8)
}

const assertKeyLength = (key: Buffer): void => {
  if (key.length !== KEY_LEN_BYTES) {
    throw new Error(`key must be ${KEY_LEN_BYTES} bytes (got ${key.length})`)
  }
}

// Ciphertext layout: <key id>:<nonce>:<ciphertext + tag>, all base64 but the id
export const createEncrypter = (key: Buffer): SecretEncrypter => {
  assertKeyLength(key)
  const keyId = keyIdOf(key)

  const encrypt = (plaintext: string, aad: string): string => {
    const nonce = randomBytes(NONCE_LEN_BYTES)
    const cipher = createCipheriv(ALGO, key, nonce, {
      authTagLength: TAG_LEN_BYTES,
    })
    cipher.setAAD(Buffer.from(aad, 'utf8'))
    const enc = Buffer.concat([
      cipher.update(plaintext, 'utf8'),
      cipher.final(),
    ])
    const payload = Buffer.concat([enc, cipher.getAuthTag()])
    return `${keyId}:${nonce.toString('base64')}:${payload.toString('base64')}`
  }

  const decrypt = (ciphertext: string, aad: string): string => {
    const parts = ciphertext.split(':')
    if (parts.length !== 3) {
      throw new Error('malformed ciphertext: expected 3 colon-delimited parts')
    }
    const [id = '', nonceB64 = '', payloadB64 = ''] = parts
    if (id !== keyId) {
      throw new Error(`no key for ciphertext key id ${id}`)
    }
    const nonce = Buffer.from(nonceB64, 'base64')
    if (nonce.length !== NONCE_LEN_BYTES) {
      throw new Error('malformed ciphertext: bad nonce')
    }
    const payload = Buffer.from(payloadB64, 'base64')
    if (payload.length < TAG_LEN_BYTES) {
      throw new Error('malformed ciphertext: payload too short')
    }
    const decipher = createDecipheriv(ALGO, key, nonce, {
      authTagLength: TAG_LEN_BYTES,
    })
    decipher.setAAD(Buffer.from(aad, 'utf8'))
    decipher.setAuthTag(payload.subarray(payload.length - TAG_LEN_BYTES))
    return Buffer.concat([
      decipher.update(payload.subarray(0, payload.length - TAG_LEN_BYTES)),
      decipher.final(),
    ]).toString('utf8')
  }

  return { encrypt, decrypt }
}

export const loadMasterKeyFromEnv = (envValue: string | undefined): Buffer => {
  if (!envValue) {
    throw new Error('ORMOD_SECRET_KEY is not set')
  }
  const key = Buffer.from(envValue, 'base64')
  if (key.length !== KEY_LEN_BYTES) {
    throw new Error(
      `ORMOD_SECRET_KEY must decode to ${KEY_LEN_BYTES} bytes; got ${key.length}. Regenerate with: openssl rand -base64 32`
    )
  }
  return key
}
