import swaggerUi from '@fastify/swagger-ui'

export const autoConfig = () => {
  return {
    routePrefix: '/api/docs',
    staticCSP: true,
    // the one inline style swagger-ui's bundle injects; recheck on upgrades
    transformStaticCSP: (header: string): string => {
      return header.replace(/style-src [^;]*/, (directive) => {
        return `${directive} 'sha256-RL3ie0nH+Lzz2YNqQN83mnU0J1ot4QL7b99vMdIX99w='`
      })
    },
  }
}

export default swaggerUi
