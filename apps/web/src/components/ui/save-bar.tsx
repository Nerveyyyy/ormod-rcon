import type { JSX } from 'react'
import { Button } from '@/components/ui/button'
import { m } from '@/paraglide/messages.js'

interface Props {
  count: number
  pending: boolean
  onDiscard: () => void
  onSave: () => void
}

export const SaveBar = ({
  count,
  pending,
  onDiscard,
  onSave,
}: Props): JSX.Element | null => {
  if (count === 0) return null
  return (
    <section
      aria-label={m.ui_unsaved({ count })}
      className="fixed inset-x-4 bottom-5 z-30 mx-auto flex max-w-xl items-center justify-between gap-3 rounded-xl border border-line-2 bg-raised py-2 pr-2 pl-4 shadow-[var(--float-shadow)]"
    >
      <span className="text-[14.5px] text-fg">{m.ui_unsaved({ count })}</span>
      <div className="flex gap-2">
        <Button
          variant="plain"
          size="sm"
          disabled={pending}
          onClick={onDiscard}
        >
          {m.ui_discard()}
        </Button>
        <Button variant="light" size="sm" disabled={pending} onClick={onSave}>
          {pending ? m.ui_saving() : m.ui_save()}
        </Button>
      </div>
    </section>
  )
}
