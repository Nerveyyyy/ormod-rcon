// makes the request's user, org and role readable from code that never gets
// `request`, such as log mixins or audit writes inside services
import { fastifyRequestContext } from '@fastify/request-context'
import type { Auth } from '@ormod/auth'

declare module '@fastify/request-context' {
  interface RequestContextData {
    user: Auth['$Infer']['Session']['user'] | null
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
