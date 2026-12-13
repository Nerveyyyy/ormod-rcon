import type { JSX } from 'react'
import { Input } from '@/components/ui/input'
import { SettingRow } from '@/components/ui/setting-row'
import { Textarea } from '@/components/ui/textarea'
import { Toggle } from '@/components/ui/toggle'
import type { SettingValue } from './model'
import { fieldValue, labelOf } from './model'

interface Props {
  name: string
  original: SettingValue
  // what the field holds now, unset until it is edited
  draft: string | boolean | undefined
  changed: boolean
  disabled: boolean
  onChange: (name: string, next: string | boolean) => void
}

export const SettingField = ({
  name,
  original,
  draft,
  changed,
  disabled,
  onChange,
}: Props): JSX.Element => {
  const value = draft ?? fieldValue(original)
  const id = `setting-${name}`

  let control: JSX.Element
  if (typeof original === 'boolean') {
    control = (
      <Toggle
        id={id}
        checked={value === true}
        disabled={disabled}
        onChange={(next) => {
          onChange(name, next)
        }}
      />
    )
  } else if (name === 'Description') {
    control = (
      <Textarea
        id={id}
        value={String(value)}
        disabled={disabled}
        spellCheck={false}
        onChange={(event) => {
          onChange(name, event.target.value)
        }}
      />
    )
  } else {
    const numeric = typeof original === 'number'
    control = (
      <Input
        id={id}
        type={numeric ? 'number' : 'text'}
        step={numeric && !Number.isInteger(original) ? 'any' : undefined}
        value={String(value)}
        disabled={disabled}
        spellCheck={false}
        onChange={(event) => {
          onChange(name, event.target.value)
        }}
      />
    )
  }

  return (
    <SettingRow
      label={labelOf(name)}
      htmlFor={id}
      hint={name}
      mono
      changed={changed}
    >
      {control}
    </SettingRow>
  )
}
