export class ApiError extends Error {
  statusCode: number
  code?: string

  constructor(statusCode: number, message: string, code?: string) {
    super(message)
    this.name = 'ApiError'
    this.statusCode = statusCode
    this.code = code
  }
}

export class NetworkError extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options)
    this.name = 'NetworkError'
  }
}

const FETCH_TIMEOUT_MS = 15_000

export const apiFetch: typeof fetch = async (input, init) => {
  const timeout = AbortSignal.timeout(FETCH_TIMEOUT_MS)
  const signal = init?.signal
    ? AbortSignal.any([init.signal, timeout])
    : timeout
  try {
    return await fetch(input, { ...init, signal })
  } catch (cause) {
    throw new NetworkError('Network request failed', { cause })
  }
}

interface ApiOptions {
  method?: string
  body?: unknown
  query?: Record<string, string | number | boolean | undefined>
}

// JSON in and out for the dashboard's own endpoints
export const api = async <T>(
  path: string,
  { method = 'GET', body, query = {} }: ApiOptions = {}
): Promise<T> => {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined) params.set(key, String(value))
  }
  const search = params.size > 0 ? `?${params}` : ''
  const res = await apiFetch(`${path}${search}`, {
    method,
    headers:
      body === undefined ? undefined : { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  if (!res.ok) {
    const error = (await res.json().catch(() => {
      return {}
    })) as { message?: string; code?: string }
    throw new ApiError(
      res.status,
      error.message ?? 'Request failed',
      error.code
    )
  }
  if (res.status === 204) return undefined as T
  return (await res.json()) as T
}
