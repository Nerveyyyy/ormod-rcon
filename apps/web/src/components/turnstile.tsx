import type { JSX } from 'react'
import { useEffect, useRef } from 'react'

interface TurnstileApi {
  render: (
    container: HTMLElement,
    options: {
      sitekey: string
      theme: 'dark'
      callback: (token: string) => void
      'expired-callback': () => void
      'error-callback': () => void
    }
  ) => string
  remove: (widgetId: string) => void
}

declare global {
  interface Window {
    turnstile?: TurnstileApi
  }
}

const SCRIPT_URL =
  'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'

let scriptLoad: Promise<TurnstileApi> | undefined

const loadScript = (): Promise<TurnstileApi> => {
  scriptLoad ??= new Promise((resolve, reject) => {
    const script = document.createElement('script')
    script.src = SCRIPT_URL
    script.async = true
    script.onload = (): void => {
      if (window.turnstile) resolve(window.turnstile)
      else reject(new Error('Turnstile did not load'))
    }
    script.onerror = (): void => {
      scriptLoad = undefined
      reject(new Error('Turnstile did not load'))
    }
    document.head.append(script)
  })
  return scriptLoad
}

// the api puts the site key in a meta tag when captcha is on
export const turnstileSiteKey = (): string | undefined => {
  return (
    document
      .querySelector('meta[name="turnstile-site-key"]')
      ?.getAttribute('content') || undefined
  )
}

// a token works once, so render it with a new key to get a fresh widget
interface Props {
  siteKey: string
  onToken: (token: string | null) => void
}

export const Turnstile = ({ siteKey, onToken }: Props): JSX.Element => {
  const container = useRef<HTMLDivElement>(null)
  const onTokenRef = useRef(onToken)
  onTokenRef.current = onToken

  useEffect(() => {
    let widgetId: string | undefined
    let cancelled = false
    const mount = async (): Promise<void> => {
      try {
        const api = await loadScript()
        if (cancelled || !container.current) return
        widgetId = api.render(container.current, {
          sitekey: siteKey,
          theme: 'dark',
          callback: (token) => {
            onTokenRef.current(token)
          },
          'expired-callback': () => {
            onTokenRef.current(null)
          },
          'error-callback': () => {
            onTokenRef.current(null)
          },
        })
      } catch {
        // the widget stays blank and submit stays disabled
      }
    }
    void mount()
    return (): void => {
      cancelled = true
      if (widgetId) window.turnstile?.remove(widgetId)
    }
  }, [siteKey])

  return <div ref={container} data-testid="turnstile" className="min-h-16.25" />
}
