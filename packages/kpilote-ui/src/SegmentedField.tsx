import { useId } from 'react'

import { Field } from './Field'
import { SegmentedControl, type SegmentedControlOption } from './SegmentedControl'

type SegmentedFieldProps<T extends string> = {
  label: string
  value: T
  onValueChange: (value: T) => void
  options: readonly SegmentedControlOption<T>[]
  required?: boolean | undefined
  hint?: string | undefined
  description?: string | undefined
  hideLabel?: boolean | undefined
  error?: string | undefined
}

// Champ « bascule segmentée » contrôlé (value/onValueChange) : Field (label,
// description, erreur) + SegmentedControl partagé, associés par aria-labelledby
// et aria-describedby. S'utilise tel quel hors formulaire, ou dans un <Controller>
// RHF au call-site (comme les Pickers) en passant error={fieldState.error?.message}.
export function SegmentedField<T extends string>({
  label,
  value,
  onValueChange,
  options,
  required,
  hint,
  description,
  hideLabel,
  error,
}: SegmentedFieldProps<T>) {
  const labelId = useId()
  const descriptionId = useId()

  return (
    <Field
      label={label}
      required={required}
      hint={hint}
      description={description}
      descriptionId={descriptionId}
      hideLabel={hideLabel}
      error={error}
      labelId={labelId}
    >
      <SegmentedControl
        aria-labelledby={labelId}
        aria-describedby={description ? descriptionId : undefined}
        value={value}
        onValueChange={onValueChange}
        options={options}
        // À la largeur de ses options : étirée sur tout le champ, la piste grise se
        // lirait comme un champ de saisie désactivé.
        className="flex w-fit"
      />
    </Field>
  )
}
