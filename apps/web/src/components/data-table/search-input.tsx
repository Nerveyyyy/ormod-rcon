import { IconSearch } from '@tabler/icons-react'
import type { JSX } from 'react'
import { useEffect, useState } from 'react'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'

interface SearchInputProps {
  value: string
  // keep it stable (useCallback), a new function restarts the wait
  onChange: (value: string) => void
  label: string
  placeholder?: string
  className?: string
}

const DEBOUNCE_MS = 300

export const SearchInput = ({
  value,
  onChange,
  label,
  placeholder,
  className,
}: SearchInputProps): JSX.Element => {
  const [text, setText] = useState(value)

  // the URL changed on its own, e.g. the back button
  useEffect(() => {
    setText(value)
  }, [value])

  useEffect(() => {
    if (text === value) return
    const timer = setTimeout(() => {
      onChange(text)
    }, DEBOUNCE_MS)
    return () => {
      clearTimeout(timer)
    }
  }, [text, value, onChange])

  return (
    <div className={cn('relative', className)}>
      <IconSearch
        size={16}
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted-foreground"
      />
      <Input
        type="search"
        aria-label={label}
        placeholder={placeholder}
        value={text}
        onChange={(event) => {
          setText(event.target.value)
        }}
        className="pl-9"
      />
    </div>
  )
}
