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
    env: {
      NODE_ENV: 'development',
    },
    server: {
      deps: {
        inline: ['@fastify/autoload'],
      },
    },
    projects: [
      {
        test: {
          name: 'unit',
          exclude: ['**/node_modules/**', '**/*.integration.test.ts'],
          setupFiles: ['./test/setup.ts'],
        },
      },
      {
        test: {
          name: 'integration',
          include: ['test/**/*.integration.test.ts'],
          globalSetup: ['./test/global-setup.ts'],
          // each file boots the real app, and under-pressure answers 503
          // when parallel files starve its event loop
          fileParallelism: false,
        },
      },
    ],
  },
})
