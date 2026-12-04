import { defaultServerConditions, defineConfig } from 'vite'

export default defineConfig({
  ssr: {
    resolve: {
      conditions: [...defaultServerConditions, '@ormod/source'],
    },
  },
})
