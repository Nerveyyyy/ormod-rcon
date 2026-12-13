// holds the request's user, org and role for the length of the request
import { fastifyRequestContext } from '@fastify/request-context'
import type { Session } from '@ormod/auth'

declare module '@fastify/request-context' {
  interface RequestContextData {
    user: Session['user'] | null
    organizationId: string | null
    role: string | null
  }
}

export const autoConfig = () => {
  return {
    defaultStoreValues: {
      user: null,
      organizationId: null,
      role: null,
    },
  }
}

export default fastifyRequestContext
