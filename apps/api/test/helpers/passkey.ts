import type { KeyObject } from 'node:crypto'
import {
  createHash,
  generateKeyPairSync,
  randomBytes,
  randomUUIDv7,
  sign,
} from 'node:crypto'
import { passkey } from '@ormod/database'
import type { FastifyInstance } from 'fastify'
import { cookieOf } from './integration.js'

export interface TestPasskey {
  credentialId: string
  privateKey: KeyObject
}

const sha256 = (data: string | Buffer): Buffer => {
  return createHash('sha256').update(data).digest()
}

// stores a passkey the way a registration would, and keeps its private key
export const addPasskey = async (
  app: FastifyInstance,
  userId: string
): Promise<TestPasskey> => {
  const { publicKey, privateKey } = generateKeyPairSync('ec', {
    namedCurve: 'P-256',
  })
  const { x = '', y = '' } = publicKey.export({ format: 'jwk' })
  // a COSE ES256 key: kty EC2, alg -7, crv P-256, then x and y
  const cose = Buffer.concat([
    Buffer.from('a5010203262001215820', 'hex'),
    Buffer.from(x, 'base64url'),
    Buffer.from('225820', 'hex'),
    Buffer.from(y, 'base64url'),
  ])
  const credentialId = randomBytes(16).toString('base64url')
  await app.db.insert(passkey).values({
    id: randomUUIDv7(),
    userId,
    publicKey: cose.toString('base64'),
    credentialID: credentialId,
    counter: 0,
    deviceType: 'singleDevice',
    backedUp: false,
  })
  return { credentialId, privateKey }
}

// the browser half of a passkey sign-in
export const signInWithPasskey = async (
  app: FastifyInstance,
  { credentialId, privateKey }: TestPasskey,
  payload: object = {}
) => {
  const publicUrl = new URL(app.config.PUBLIC_URL)
  const options = await app.inject(
    '/api/auth/passkey/generate-authenticate-options'
  )
  const clientData = Buffer.from(
    JSON.stringify({
      type: 'webauthn.get',
      challenge: options.json().challenge,
      origin: publicUrl.origin,
    })
  )
  // user present and verified, counter 0
  const authenticatorData = Buffer.concat([
    sha256(publicUrl.hostname),
    Buffer.from('0500000000', 'hex'),
  ])
  const signature = sign(
    'sha256',
    Buffer.concat([authenticatorData, sha256(clientData)]),
    privateKey
  )
  const res = await app.inject({
    method: 'POST',
    url: '/api/auth/passkey/verify-authentication',
    headers: { cookie: cookieOf(options.headers['set-cookie']) },
    payload: {
      ...payload,
      response: {
        id: credentialId,
        rawId: credentialId,
        type: 'public-key',
        clientExtensionResults: {},
        response: {
          clientDataJSON: clientData.toString('base64url'),
          authenticatorData: authenticatorData.toString('base64url'),
          signature: signature.toString('base64url'),
        },
      },
    },
  })
  return { res, cookie: cookieOf(res.headers['set-cookie']) }
}
