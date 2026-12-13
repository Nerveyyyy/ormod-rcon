import { IconX } from '@tabler/icons-react'
import type { JSX, KeyboardEvent, ReactNode } from 'react'
import { useState } from 'react'
import { Label } from '@/components/ui/label'
import { m } from '@/paraglide/messages.js'
import { useFieldContext } from './form-context'

interface Props {
  id: string
  label: ReactNode
  hint?: string
  placeholder?: string
  maxLength?: number
  maxItems?: number
}

// short strings typed one at a time, Enter or a comma adds one
export const TagsField = ({
  id,
  label,
  hint,
  placeholder,
  maxLength = 100,
  maxItems = 20,
}: Props): JSX.Element => {
  const field = useFieldContext<string[]>()
  const [text, setText] = useState('')
  const tags = field.state.value
  const first = field.state.meta.errors[0]
  const message = typeof first === 'string' ? first : undefined

  const add = (): void => {
    const next = text.trim()
    setText('')
    if (next === '' || tags.includes(next) || tags.length >= maxItems) return
    field.handleChange([...tags, next])
  }
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>): void => {
    if (event.key === 'Enter' || event.key === ',') {
      event.preventDefault()
      add()
    } else if (event.key === 'Backspace' && text === '' && tags.length > 0) {
      field.handleChange(tags.slice(0, -1))
    }
  }

  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <div className="flex min-h-[38px] flex-wrap items-center gap-1.5 rounded-lg border border-line-2 bg-ground px-2 py-1.5 focus-within:border-accent focus-within:shadow-[0_0_0_3px_color-mix(in_srgb,var(--accent)_20%,transparent)]">
        {tags.map((tag) => {
          return (
            <span
              key={tag}
              className="inline-flex h-6 items-center gap-1 rounded-full border border-line-2 pr-1 pl-2.5 text-[13px] text-fg"
            >
              {tag}
              <button
                type="button"
                aria-label={m.ui_tag_remove({ tag })}
                className="inline-flex size-4 items-center justify-center rounded-full text-muted hover:text-fg"
                onClick={() => {
                  field.handleChange(
                    tags.filter((value) => {
                      return value !== tag
                    })
                  )
                }}
              >
                <IconX size={12} aria-hidden="true" />
              </button>
            </span>
          )
        })}
        <input
          id={id}
          value={text}
          maxLength={maxLength}
          placeholder={tags.length === 0 ? placeholder : undefined}
          autoComplete="off"
          onChange={(event) => {
            setText(event.target.value)
          }}
          onKeyDown={onKeyDown}
          onBlur={() => {
            add()
            field.handleBlur()
          }}
          className="min-w-24 flex-1 bg-transparent px-1 text-[14.5px] text-fg placeholder:text-dim focus-visible:outline-none"
        />
      </div>
      {message && <p className="text-xs text-bad">{message}</p>}
      {hint && !message && <p className="text-xs text-muted">{hint}</p>}
    </div>
  )
}
