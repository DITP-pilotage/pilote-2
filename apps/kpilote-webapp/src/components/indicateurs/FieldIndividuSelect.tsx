import { useId } from 'react'

import { Field } from '@pilote/kpilote-ui/Field'

import { IndividuSelect } from '@/components/indicateurs/IndividuSelect'

// Champ « Individu » : Field (label) + IndividuSelect, avec un id généré par
// useId pour l'association label ↔ contrôle. Factorise le combo répété dans les
// tableaux de bord indicateurs/collections.
export function FieldIndividuSelect({
  label = 'Individu',
  referentielIds,
  value,
  onChange,
  placeholder,
  onClear,
  className,
  inline,
}: {
  label?: string
  referentielIds: ReadonlyArray<string>
  value: string
  onChange: (next: { individu: string; referentiel: string }) => void
  placeholder?: string
  onClear?: (() => void) | undefined
  className?: string | undefined
  // Libellé à gauche du sélecteur, pour une barre de contexte sur une ligne.
  inline?: boolean | undefined
}) {
  const selectId = useId()

  return (
    <Field label={label} htmlFor={selectId} inline={inline}>
      <IndividuSelect
        id={selectId}
        referentielIds={referentielIds}
        value={value}
        onChange={onChange}
        {...(placeholder ? { placeholder } : {})}
        onClear={onClear}
        className={className}
      />
    </Field>
  )
}
