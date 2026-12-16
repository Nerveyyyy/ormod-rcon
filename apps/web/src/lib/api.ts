export class ApiError extends Error {
  statusCode: number
  code?: string
  retryAfter?: number

  constructor(
    statusCode: number,
    message: string,
    code?: string,
    retryAfter?: number
  ) {
    super(message)
    this.name = 'ApiError'
    this.statusCode = statusCode
    this.code = code
    this.retryAfter = retryAfter
  }
}

export class NetworkError extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options)
    this.name = 'NetworkError'
  }
}

const FETCH_TIMEOUT_MS = 15_000
// for a map file on a slow connection
export const FILE_TIMEOUT_MS = 120_000

// better-fetch drops response headers from its errors, so a 429 carries its
// wait in the body
const withRetryAfter = async (res: Response): Promise<Response> => {
  if (res.status !== 429) return res
  const seconds = Number(
    res.headers.get('x-retry-after') ?? res.headers.get('retry-after')
  )
  if (!Number.isFinite(seconds) || seconds <= 0) return res
  const body = (await res.json().catch(() => {
    return {}
  })) as Record<string, unknown>
  return new Response(JSON.stringify({ ...body, retryAfter: seconds }), {
    status: res.status,
    statusText: res.statusText,
    headers: { 'content-type': 'application/json' },
  })
}

export const apiFetch = async (
  input: RequestInfo | URL,
  init?: RequestInit,
  timeoutMs = FETCH_TIMEOUT_MS
): Promise<Response> => {
  const timeout = AbortSignal.timeout(timeoutMs)
  const signal = init?.signal
    ? AbortSignal.any([init.signal, timeout])
    : timeout
  try {
    return await withRetryAfter(await fetch(input, { ...init, signal }))
  } catch (cause) {
    throw new NetworkError('Network request failed', { cause })
  }
}

export const toApiError = async (res: Response): Promise<ApiError> => {
  const error = (await res.json().catch(() => {
    return {}
  })) as { message?: string; code?: string; retryAfter?: number }
  return new ApiError(
    res.status,
    error.message ?? 'Request failed',
    error.code,
    error.retryAfter
  )
}

interface ApiOptions {
  method?: string
  timeoutMs?: number
  body?: unknown
  // an array repeats the key, for a filter that takes several values
  query?: Record<string, string | number | boolean | string[] | undefined>
}

// JSON in and out for the dashboard's own endpoints
export const api = async <T>(
  path: string,
  { method = 'GET', body, query = {}, timeoutMs }: ApiOptions = {}
): Promise<T> => {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(query)) {
    if (Array.isArray(value)) {
      for (const item of value) params.append(key, item)
    } else if (value !== undefined) params.set(key, String(value))
  }
  const search = params.size > 0 ? `?${params}` : ''
  const res = await apiFetch(
    `${path}${search}`,
    {
      method,
      headers:
        body === undefined ? undefined : { 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    },
    timeoutMs
  )
  if (!res.ok) throw await toApiError(res)
  if (res.status === 204) return undefined as T
  return (await res.json()) as T
}
