import { defaultServerConditions } from 'vite'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  ssr: {
    resolve: {
      conditions: [...defaultServerConditions, '@ormod/source'],
    },
  },
  test: {
    environment: 'node',
    // each integration file boots the real app, and under-pressure answers 503
    // when parallel files starve its event loop
    fileParallelism: false,
    env: {
      NODE_ENV: 'development',
    },
    server: {
      deps: {
        inline: ['@fastify/autoload'],
      },
    },
  },
})
