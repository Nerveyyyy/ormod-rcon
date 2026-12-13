import underPressure from '@fastify/under-pressure'

declare module 'fastify' {
  interface FastifyContextConfig {
    pressureHandler?: underPressure.FastifyUnderPressureOptions['pressureHandler']
  }
}

export const autoConfig = () => {
  return {
    maxEventLoopDelay: 1_000,
    maxEventLoopUtilization: 0.98,
    eventLoopUtilizationMode: 'interval' as const,
    maxHeapUsedBytes: 500 * 1024 * 1024,
    maxRssBytes: 1_000_000_000,
    retryAfter: 10,
    message: 'Server under pressure - try again shortly',
    exposeStatusRoute: false,
  }
}

export default underPressure
