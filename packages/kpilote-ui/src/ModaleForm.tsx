import { useEffect, useId } from 'react'
import type { ReactNode } from 'react'
import type { FieldValues, UseFormReturn } from 'react-hook-form'

import { Button } from './Button'
import { Modale } from './Modale'

export type ModaleFormAction<TValues extends FieldValues> = {
  label: string
  /** Reçoit les valeurs validées par le formulaire. La modale reste ouverte : l'appelant la ferme. */
  onSubmit: (values: TValues) => void | Promise<void>
  variant?: 'primary' | 'secondary'
  icon?: ReactNode
  /** Action indisponible tant que la saisie ne la permet pas (un champ requis pour publier). */
  disabled?: boolean
}

// Une modale qui porte un formulaire react-hook-form. Le pied affiche « Annuler » puis
// les actions dans l'ordre donné ; la dernière est l'action principale, déclenchée aussi
// par Entrée. Chaque action valide le formulaire avant de recevoir ses valeurs, et toutes
// se désactivent pendant l'envoi.
export function ModaleForm<TValues extends FieldValues>({
  open,
  onClose,
  titre,
  description,
  form,
  actions,
  pending = false,
  children,
}: {
  open: boolean
  onClose: () => void
  titre: string
  description?: ReactNode
  form: UseFormReturn<TValues>
  /** Au moins une action ; la dernière est l'action principale. */
  actions: readonly [ModaleFormAction<TValues>, ...ModaleFormAction<TValues>[]]
  /** Écriture en cours hors du formulaire (une mutation lancée par `mutate`). */
  pending?: boolean
  children: ReactNode
}): React.JSX.Element {
  const formId = useId()
  const busy = form.formState.isSubmitting || pending
  const principale = actions[actions.length - 1] ?? actions[0]

  useEffect(() => {
    if (!open) {
      form.reset()
    }
  }, [open, form])

  const footer = (
    <>
      <Button variant="tertiary" type="button" onClick={onClose} disabled={busy}>
        Annuler
      </Button>
      {actions.map((action) => {
        const disabled = busy || action.disabled === true
        if (action === principale) {
          return (
            <Button
              key={action.label}
              variant={action.variant ?? 'primary'}
              type="submit"
              form={formId}
              disabled={disabled}
            >
              {action.icon}
              {action.label}
            </Button>
          )
        }
        return (
          <Button
            key={action.label}
            variant={action.variant ?? 'primary'}
            type="button"
            onClick={() => void form.handleSubmit(action.onSubmit)()}
            disabled={disabled}
          >
            {action.icon}
            {action.label}
          </Button>
        )
      })}
    </>
  )

  return (
    <Modale open={open} onClose={onClose} titre={titre} description={description} footer={footer}>
      <form
        id={formId}
        onSubmit={(event) => {
          void form.handleSubmit(principale.onSubmit)(event)
        }}
      >
        {children}
      </form>
    </Modale>
  )
}
