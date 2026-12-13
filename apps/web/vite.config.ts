import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { paraglideVitePlugin } from '@inlang/paraglide-js'
import tailwindcss from '@tailwindcss/vite'
import { tanstackRouter } from '@tanstack/router-plugin/vite'
import react from '@vitejs/plugin-react'
import type { Plugin } from 'vite'
import { defaultClientConditions, defineConfig, loadEnv } from 'vite'

const here = path.dirname(fileURLToPath(import.meta.url))

const rootPkg = JSON.parse(
  readFileSync(path.resolve(here, '../../package.json'), 'utf8')
) as { version: string }

const apiTarget = `http://localhost:${process.env.PORT ?? '3000'}`
const publicUrl = new URL(process.env.PUBLIC_URL ?? 'http://localhost:5173')
// vite binds ::1 and the api 127.0.0.1, so a shared port starts both silently
if (publicUrl.port === new URL(apiTarget).port) {
  throw new Error(
    `PUBLIC_URL (${publicUrl.origin}) uses the api port. In dev it is the ` +
      'Vite server, e.g. http://localhost:5173'
  )
}

// the api injects this meta tag when it serves the built app
const turnstileSiteKey = (mode: string): Plugin => {
  const env = loadEnv(mode, path.resolve(here, '../..'), '')
  const siteKey =
    env.TURNSTILE_SITE_KEY && env.TURNSTILE_SECRET_KEY
      ? env.TURNSTILE_SITE_KEY
      : undefined
  return {
    name: 'turnstile-site-key',
    transformIndexHtml: () => {
      if (!siteKey) return
      return [
        {
          tag: 'meta',
          attrs: { name: 'turnstile-site-key', content: siteKey },
          injectTo: 'head',
        },
      ]
    },
  }
}

export default defineConfig(({ mode }) => ({
  define: {
    __APP_VERSION__: JSON.stringify(rootPkg.version),
  },
  plugins: [
    turnstileSiteKey(mode),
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
  // in dev PUBLIC_URL is this server, the address the browser opens
  server: {
    port: Number(publicUrl.port) || 5173,
    // another port would not match PUBLIC_URL, so sign-in would fail
    strictPort: true,
    proxy: {
      '/api': apiTarget,
      '/mcp': apiTarget,
      '/.well-known': apiTarget,
    },
  },
}))
