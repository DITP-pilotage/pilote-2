import { useId, type InputHTMLAttributes, type Ref } from 'react'

import { Field } from './Field'
import { clsxm } from './clsxm'
import { FIELD_CLASS_NAME } from './fieldClassName'

export type FieldInputProps = InputHTMLAttributes<HTMLInputElement> & {
  label: string
  required?: boolean
  hint?: string | undefined
  error?: string | undefined
  hideLabel?: boolean
  ref?: Ref<HTMLInputElement>
}

export function FieldInput({
  label,
  required,
  hint,
  error,
  hideLabel,
  className,
  readOnly,
  id,
  ref,
  ...props
}: FieldInputProps) {
  const generatedId = useId()
  const fieldId = id ?? generatedId
  return (
    <Field
      label={label}
      required={required}
      hint={hint}
      error={error}
      hideLabel={hideLabel}
      htmlFor={fieldId}
    >
      <input
        id={fieldId}
        ref={ref}
        readOnly={readOnly}
        className={clsxm(
          FIELD_CLASS_NAME,
          'h-control w-full px-3 text-sm',
          readOnly && 'bg-surface-muted text-text-muted shadow-none hover:bg-surface-muted',
          className,
        )}
        {...props}
      />
    </Field>
  )
}
