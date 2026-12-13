import { createFormHook } from '@tanstack/react-form'
import { CheckboxField } from './checkbox-field'
import { CheckboxGroupField } from './checkbox-group-field'
import { Form } from './form'
import { fieldContext, formContext } from './form-context'
import { SelectField } from './select-field'
import { TagsField } from './tags-field'
import { TextAreaField } from './text-area-field'
import { TextField } from './text-field'

export const { useAppForm } = createFormHook({
  fieldComponents: {
    TextField,
    TextAreaField,
    CheckboxField,
    CheckboxGroupField,
    SelectField,
    TagsField,
  },
  formComponents: { Form },
  fieldContext,
  formContext,
})
