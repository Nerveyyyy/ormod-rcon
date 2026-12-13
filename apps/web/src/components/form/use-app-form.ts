import { createFormHook } from '@tanstack/react-form'
import { CheckboxField } from './checkbox-field'
import { Form } from './form'
import { fieldContext, formContext } from './form-context'
import { SelectField } from './select-field'
import { TextField } from './text-field'

export const { useAppForm } = createFormHook({
  fieldComponents: { TextField, CheckboxField, SelectField },
  formComponents: { Form },
  fieldContext,
  formContext,
})
