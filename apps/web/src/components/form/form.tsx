import type { ComponentProps, JSX } from 'react'
import { useFormContext } from './form-context'

export const Form = (props: ComponentProps<'form'>): JSX.Element => {
  const form = useFormContext()
  return (
    <form
      {...props}
      onSubmit={(e) => {
        e.preventDefault()
        e.stopPropagation()
        void form.handleSubmit()
      }}
    />
  )
}
