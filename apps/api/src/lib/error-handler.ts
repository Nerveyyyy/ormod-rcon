import { STATUS_CODES } from 'node:http'
import type { FastifyError, FastifyReply, FastifyRequest } from 'fastify'
import { logUrl } from './logger.js'

export const errorHandler = (
  err: FastifyError,
  request: FastifyRequest,
  reply: FastifyReply
): FastifyReply => {
  const statusCode =
    err.statusCode && err.statusCode >= 400 ? err.statusCode : 500
  const context = {
    err,
    request: {
      method: request.method,
      url: logUrl(request.url),
      params: request.params,
    },
  }
  if (err.code === 'FST_UNDER_PRESSURE') {
    request.log.warn({ request: context.request }, err.message)
  } else if (statusCode >= 500) {
    request.log.error(context, 'Unhandled error occurred')
  } else {
    request.log.warn(context, 'Request failed')
  }

  // a 503 is shed load or an unavailable dependency, so its message helps
  // the caller
  const exposed = statusCode < 500 || statusCode === 503
  return reply.code(statusCode).send({
    statusCode,
    code: exposed ? err.code : undefined,
    error: STATUS_CODES[statusCode],
    message: exposed ? err.message : 'Internal Server Error',
  })
}
