import { defaultClientConditions, defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { paraglideVitePlugin } from '@inlang/paraglide-js'
import { tanstackRouter } from '@tanstack/router-plugin/vite'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))

const rootPkg = JSON.parse(
  readFileSync(path.resolve(here, '../../package.json'), 'utf8')
) as { version: string }

const apiTarget = `http://localhost:${process.env.PORT ?? '3000'}`

export default defineConfig({
  define: {
    __APP_VERSION__: JSON.stringify(rootPkg.version),
  },
  plugins: [
    tanstackRouter({
      target: 'react',
      autoCodeSplitting: true,
    }),
    paraglideVitePlugin({
      project: './project.inlang',
      outdir: './src/paraglide',
      emitTsDeclarations: true,
      strategy: ['cookie', 'preferredLanguage', 'baseLocale'],
    }),
    react(),
    tailwindcss(),
  ],
  resolve: {
    alias: {
      '@': path.resolve(here, 'src'),
    },
    // workspace packages resolve to their source, no build needed first
    conditions: [...defaultClientConditions, '@ormod/source'],
  },
  build: {
    modulePreload: {
      polyfill: false,
    },
  },
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: apiTarget,
        configure: (proxy) => {
          // the api checks Origin against PUBLIC_URL (changeOrigin only rewrites
          // Host). Only this dev server's own origin is rewritten, so a page on
          // another local port still fails the check.
          proxy.on('proxyReq', (proxyReq, req) => {
            if (proxyReq.getHeader('origin') === `http://${req.headers.host}`) {
              proxyReq.setHeader('origin', apiTarget)
            }
          })
        },
      },
    },
  },
})
