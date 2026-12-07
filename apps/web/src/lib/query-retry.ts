import { ApiError } from '@/lib/api'

export const shouldRetry = (failureCount: number, error: Error): boolean => {
  return (
    failureCount < 1 && !(error instanceof ApiError && error.statusCode < 500)
  )
}
