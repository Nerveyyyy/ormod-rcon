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

export const request = async <T>(
  method: string,
  path: string,
  body?: unknown
): Promise<T> => {
  const res = await apiFetch(path, {
    method,
    credentials: 'include',
    headers:
      body === undefined ? undefined : { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  if (!res.ok) {
    const err = (await res.json().catch(() => {
      return {}
    })) as { message?: string; code?: string }
    throw new ApiError(res.status, err.message ?? '', err.code)
  }
  return res.status === 204 ? (undefined as T) : ((await res.json()) as T)
}
