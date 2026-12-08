import { type ModaleFormAction } from '@pilote/kpilote-ui/ModaleForm'
import { Send } from 'lucide-react'
import { type FieldValues } from 'react-hook-form'

export type StatutDemande = 'PUBLIE' | undefined

// Les boutons des modales d'écriture. Un élément publié s'enregistre ; un nouvel
// élément ou un brouillon s'enregistre en brouillon ou se publie.
export const buildActionsEcriture = <TValues extends FieldValues>({
  publie,
  publicationBloquee,
  enregistrer,
}: {
  publie: boolean
  /** Publier exige un niveau de confiance tant qu'aucun n'est choisi. */
  publicationBloquee: boolean
  enregistrer: (values: TValues, statut: StatutDemande) => void | Promise<void>
}): readonly [ModaleFormAction<TValues>, ...ModaleFormAction<TValues>[]] => {
  if (publie) {
    return [{ label: 'Enregistrer', onSubmit: (values) => enregistrer(values, undefined) }]
  }
  return [
    {
      label: 'Enregistrer le brouillon',
      variant: 'secondary',
      onSubmit: (values) => enregistrer(values, undefined),
    },
    {
      label: 'Publier',
      icon: <Send />,
      disabled: publicationBloquee,
      onSubmit: (values) => enregistrer(values, 'PUBLIE'),
    },
  ]
}
