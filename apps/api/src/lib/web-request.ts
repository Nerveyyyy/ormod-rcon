import { fromNodeHeaders } from '@ormod/auth'
import type { FastifyRequest } from 'fastify'

export const toWebRequest = (
  request: FastifyRequest,
  baseUrl: string,
  body?: BodyInit
): Request => {
  return new Request(new URL(request.url, baseUrl), {
    method: request.method,
    headers: fromNodeHeaders(request.headers),
    body,
  })
}
