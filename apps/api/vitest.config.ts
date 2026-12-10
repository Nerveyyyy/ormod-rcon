import { defaultServerConditions } from 'vite'
import { defineConfig } from 'vitest/config'

const resolve = {
  conditions: [...defaultServerConditions, '@ormod/source'],
}

export default defineConfig({
  ssr: { resolve },
  // the global setup runs in vitest's own environment, not ssr
  environments: { __vitest__: { resolve } },
  test: {
    environment: 'node',
    globalSetup: ['./test/global-setup.ts'],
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
