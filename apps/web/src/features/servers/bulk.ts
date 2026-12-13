import { useState } from 'react'
import { toast } from 'sonner'
import { m } from '@/paraglide/messages.js'

export interface BulkSummary {
  ok: number
  failed: number
  // the first failure, shown when nothing succeeded
  error: unknown
}

export const summarize = (
  results: PromiseSettledResult<unknown>[]
): BulkSummary => {
  const failures = results.filter((result) => {
    return result.status === 'rejected'
  })
  return {
    ok: results.length - failures.length,
    failed: failures.length,
    error: failures[0]?.reason,
  }
}

interface Done {
  // the toast for a full success, one player or several
  one: string
  many: string
}

// One request per item, all at once. A full success toasts and closes, a
// partial one reports the failures and closes, and when nothing went through
// the dialog stays open with the error so the person can retry.
export const useFanOut = <T>(items: T[], onClose: () => void) => {
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const run = async (
    action: (item: T) => Promise<unknown>,
    done: Done
  ): Promise<void> => {
    setPending(true)
    setError(null)
    const summary = summarize(await Promise.allSettled(items.map(action)))
    setPending(false)
    if (summary.ok === 0) {
      setError(summary.error)
      return
    }
    if (summary.failed === 0) {
      toast.success(items.length === 1 ? done.one : done.many)
    } else {
      toast.error(
        m.players_bulk_partial({
          ok: summary.ok,
          total: items.length,
          failed: summary.failed,
        })
      )
    }
    onClose()
  }
  return { run, pending, error }
}
