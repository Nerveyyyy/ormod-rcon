import swagger from '@fastify/swagger'
import { jsonSchemaTransform } from '@fastify/type-provider-zod'
import { version } from '../../lib/version.js'

export const autoConfig = () => {
  return {
    openapi: {
      info: {
        title: 'ORMOD:RCON API',
        description:
          'Self-hosted RCON dashboard API for ORMOD:Directive game servers.',
        version,
      },
    },
    transform: jsonSchemaTransform,
  }
}

export default swagger
