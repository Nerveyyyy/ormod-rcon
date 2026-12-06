import type { FastifyInstance, InjectOptions } from 'fastify'

// Browsers always send an Origin on a cookie-carrying write, so injects that
// carry a cookie get one unless the test sets its own Origin or Sec-Fetch-Site.
export const defaultOrigin = (app: FastifyInstance, origin: string): void => {
  const inject = app.inject.bind(app) as (opts: unknown) => unknown
  app.inject = ((opts: string | InjectOptions) => {
    const request = typeof opts === 'string' ? { url: opts } : opts
    const names = Object.keys(request.headers ?? {}).map((name) => {
      return name.toLowerCase()
    })
    if (
      names.includes('cookie') &&
      !names.includes('origin') &&
      !names.includes('sec-fetch-site')
    ) {
      return inject({ ...request, headers: { ...request.headers, origin } })
    }
    return inject(request)
  }) as typeof app.inject
}
