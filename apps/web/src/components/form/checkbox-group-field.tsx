import type { JSX, ReactNode } from 'react'
import { useId, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { m } from '@/paraglide/messages.js'
import { useFieldContext } from './form-context'

interface Props {
  label: ReactNode
  options: { value: string; label: string }[]
}

// past this a list gets a filter and select all
const SEARCH_FROM = 9

// several values out of a list that can run long, like the servers an
// action reaches
export const CheckboxGroupField = ({ label, options }: Props): JSX.Element => {
  const field = useFieldContext<string[]>()
  const id = useId()
  const [filter, setFilter] = useState('')
  const first = field.state.meta.errors[0]
  const message = typeof first === 'string' ? first : undefined
  const chosen = field.state.value
  const long = options.length >= SEARCH_FROM
  const needle = filter.trim().toLowerCase()
  const shown = needle
    ? options.filter((option) => {
        return option.label.toLowerCase().includes(needle)
      })
    : options
  const shownValues = shown.map((option) => {
    return option.value
  })
  const allShown = shownValues.every((value) => {
    return chosen.includes(value)
  })

  return (
    <fieldset
      className="min-w-0 space-y-2"
      aria-describedby={message ? `${id}-error` : undefined}
    >
      <legend className="mb-1.5 flex w-full items-baseline justify-between gap-3 text-sm font-medium text-fg">
        {label}
        {long && (
          <span className="font-normal text-dim tabular-nums">
            {m.ui_selected_of({ count: chosen.length, total: options.length })}
          </span>
        )}
      </legend>
      {long && (
        <div className="flex items-center gap-2">
          <Input
            type="search"
            value={filter}
            aria-label={m.ui_filter_list()}
            placeholder={m.ui_filter_list()}
            className="h-[34px] bg-ground"
            onChange={(event) => {
              setFilter(event.target.value)
            }}
          />
          <Button
            type="button"
            variant="plain"
            size="sm"
            disabled={shown.length === 0}
            onClick={() => {
              field.handleChange(
                allShown
                  ? chosen.filter((value) => {
                      return !shownValues.includes(value)
                    })
                  : [...new Set([...chosen, ...shownValues])]
              )
            }}
          >
            {allShown ? m.ui_clear_shown() : m.ui_select_shown()}
          </Button>
        </div>
      )}
      <div
        className={
          long
            ? 'max-h-[232px] space-y-0.5 overflow-y-auto rounded-lg border border-line px-3 py-2'
            : 'space-y-2'
        }
      >
        {shown.map((option) => {
          return (
            <label
              key={option.value}
              className="flex min-h-7 min-w-0 items-center gap-2 text-[14.5px] text-fg"
            >
              <input
                type="checkbox"
                checked={chosen.includes(option.value)}
                onBlur={field.handleBlur}
                onChange={(event) => {
                  field.handleChange(
                    event.target.checked
                      ? [...chosen, option.value]
                      : chosen.filter((value) => {
                          return value !== option.value
                        })
                  )
                }}
              />
              <span className="truncate">{option.label}</span>
            </label>
          )
        })}
        {shown.length === 0 && (
          <p className="py-1 text-sm text-muted">{m.ui_filter_no_match()}</p>
        )}
      </div>
      {message && (
        <p id={`${id}-error`} className="text-xs text-bad">
          {message}
        </p>
      )}
    </fieldset>
  )
}
