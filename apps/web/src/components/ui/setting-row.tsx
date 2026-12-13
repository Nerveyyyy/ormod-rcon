import type { JSX, ReactNode } from 'react'
import { Label } from '@/components/ui/label'
import { cn } from '@/lib/utils'
import { m } from '@/paraglide/messages.js'

interface RowProps {
  label: ReactNode
  htmlFor?: string
  hint?: ReactNode
  // the raw key under a label
  mono?: boolean
  changed?: boolean
  error?: string
  children: ReactNode
}

// label left, control right, a hairline under it; stacks on a narrow screen
export const SettingRow = ({
  label,
  htmlFor,
  hint,
  mono = false,
  changed = false,
  error,
  children,
}: RowProps): JSX.Element => {
  return (
    <div className="grid gap-2 border-b border-line py-3 sm:grid-cols-[1fr_280px] sm:items-center sm:gap-8">
      <div className="min-w-0 space-y-0.5">
        <div className="flex items-center gap-2">
          <Label htmlFor={htmlFor}>{label}</Label>
          {changed && (
            <span className="rounded-full bg-accent/15 px-2 text-[12px] leading-5 font-medium text-accent">
              {m.ui_changed()}
            </span>
          )}
        </div>
        {hint !== undefined && (
          <p
            className={cn(
              'text-[13px] text-dim',
              mono && 'font-mono break-all'
            )}
          >
            {hint}
          </p>
        )}
      </div>
      <div className="space-y-1.5">
        {children}
        {error && <p className="text-xs text-bad">{error}</p>}
      </div>
    </div>
  )
}

interface SectionProps {
  title: string
  description?: string
  children: ReactNode
}

export const SettingsSection = ({
  title,
  description,
  children,
}: SectionProps): JSX.Element => {
  return (
    <section className="max-w-3xl pt-8 first:pt-2">
      <h2 className="text-[17px] font-semibold text-fg">{title}</h2>
      {description && <p className="mt-1 text-sm text-muted">{description}</p>}
      <div className="mt-2 border-t border-line">{children}</div>
    </section>
  )
}
