import type { FastifyReply, FastifyRequest } from 'fastify'
import { LogController } from 'fastify'
import { stdSerializers } from 'pino'

const DROPPED_ERROR_PROPS = ['params', 'parameters', 'args']

// drizzle appends the bound values to the message and stack
export const withoutParams = (text: unknown, keepFrames: boolean): unknown => {
  if (typeof text !== 'string') return text
  return text.replace(
    keepFrames ? /\nparams:[\s\S]*?(?=\n\s+at |$)/g : /\nparams:[\s\S]*$/,
    ''
  )
}

export const serializeError = (err: unknown): unknown => {
  const out = stdSerializers.err(err as Error) as Record<string, unknown>
  if (typeof out !== 'object' || out === null) return out

  out.message = withoutParams(out.message, false)
  out.stack = withoutParams(out.stack, true)
  for (const prop of DROPPED_ERROR_PROPS) {
    delete out[prop]
  }
  return out
}

export const loggerOptions = (
  logLevel = process.env.LOG_LEVEL ?? 'info'
): Record<string, unknown> => {
  const base = {
    level: logLevel,
    base: undefined,
    serializers: { err: serializeError },
    redact: {
      paths: [
        'req.headers.authorization',
        'req.headers["x-api-key"]',
        'req.headers.cookie',
        'res.headers["set-cookie"]',
        '*.password',
      ],
      censor: '[redacted]',
    },
  }

  // turbo pipes the dev server's output, so a TTY alone misses pnpm dev
  if (process.env.NODE_ENV === 'development' || process.stdout.isTTY) {
    return {
      ...base,
      transport: {
        target: 'pino-pretty',
        options: {
          translateTime: 'HH:MM:ss Z',
          colorize: true,
          singleLine: true,
        },
      },
    }
  }

  return {
    ...base,
    formatters: {
      level: (label: string) => {
        return { level: label }
      },
    },
  }
}

// the path without its query string
export const logUrl = (url: string): string => {
  return url.split(/[?#]/, 1)[0] ?? ''
}

export class RequestLogController extends LogController {
  override incomingRequest(): void {}

  override requestCompleted(
    error: Error | null | undefined,
    request: FastifyRequest,
    reply: FastifyReply
  ): void {
    const url = logUrl(request.url)
    const { statusCode } = reply
    // a 503 is shed load or a down store, and the error handler already logged
    // its cause, so one more error line with a stack per request is noise
    const unavailable = statusCode === 503
    let level: 'debug' | 'info' | 'warn' | 'error' = 'info'
    if (unavailable) level = 'warn'
    else if (statusCode >= 500 || error) level = 'error'
    else if (statusCode >= 400) level = 'warn'
    else if (url === '/api/health') level = 'debug'

    reply.log[level](
      {
        method: request.method,
        url,
        statusCode,
        durationMs: Number(reply.elapsedTime.toFixed(1)),
        ip: request.ip,
        err: unavailable ? undefined : (error ?? undefined),
      },
      'request completed'
    )
  }
}
