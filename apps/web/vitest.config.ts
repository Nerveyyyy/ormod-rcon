import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { paraglideVitePlugin } from '@inlang/paraglide-js'
import react from '@vitejs/plugin-react'
import { defaultClientConditions } from 'vite'
import { defineConfig } from 'vitest/config'

const here = path.dirname(fileURLToPath(import.meta.url))

const rootPkg = JSON.parse(
  readFileSync(path.resolve(here, '../../package.json'), 'utf8')
) as { version: string }

export default defineConfig({
  define: {
    __APP_VERSION__: JSON.stringify(rootPkg.version),
  },
  plugins: [
    paraglideVitePlugin({
      project: './project.inlang',
      outdir: './src/paraglide',
      emitTsDeclarations: true,
      strategy: ['cookie', 'preferredLanguage', 'baseLocale'],
    }),
    react(),
  ],
  resolve: {
    alias: {
      '@': path.resolve(here, 'src'),
    },
    // workspace packages resolve to their source, no build needed first
    conditions: [...defaultClientConditions, '@ormod/source'],
  },
  test: {
    environment: 'jsdom',
    globals: true,
  },
})
