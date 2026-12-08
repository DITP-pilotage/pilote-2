import { zodResolver } from '@hookform/resolvers/zod'
import { type CommentaireApiModel } from '@pilote/kpilote-shared/commentaire'
import { indiceConfianceSchema } from '@pilote/kpilote-shared/niveauConfiance'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { z } from 'zod'

import { SelecteurNiveauConfiance } from '@/components/commentaires/SelecteurNiveauConfiance'
import { buildActionsEcriture } from '@/components/indicateurs/commentaires/actionsEcriture'
import { ChampContenuRiche } from '@/components/indicateurs/commentaires/ChampContenuRiche'
import { type NiveauCourant } from '@/components/indicateurs/commentaires/planEnregistrementNiveau'
import { useSoumettreNiveauConfiance } from '@/components/indicateurs/commentaires/useSoumettreNiveauConfiance'
import { ModaleForm } from '@pilote/kpilote-ui/ModaleForm'
import { Text } from '@pilote/kpilote-ui/Typography'

const formSchema = z.object({
  contenu: z.string(),
  indice: indiceConfianceSchema.optional(),
})
type FormValues = z.infer<typeof formSchema>

const aideOf = ({
  publie,
  publicationBloquee,
}: {
  publie: boolean
  publicationBloquee: boolean
}): string | undefined => {
  if (publie) return undefined
  if (publicationBloquee) return 'Choisissez un niveau de confiance pour publier.'
  return "Visible par vous seul tant qu'il n'est pas publié."
}

export function ModaleNiveauConfianceFormulaire({
  commentaire,
  niveauCourant,
  individuNom,
  onClose,
}: {
  commentaire: CommentaireApiModel | null
  niveauCourant: NiveauCourant | undefined
  individuNom: string
  onClose: () => void
}) {
  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: { contenu: commentaire?.contenu ?? '', indice: niveauCourant?.indice },
  })
  const soumettre = useSoumettreNiveauConfiance({
    commentaire,
    niveauCourant,
    onEnregistre: onClose,
  })
  const indice = useWatch({ control: form.control, name: 'indice' })
  const publie = commentaire?.statut === 'PUBLIE'
  // La publication exige un niveau côté API.
  const publicationBloquee = !indice

  return (
    <ModaleForm
      open
      onClose={onClose}
      titre={publie ? 'Modifier le niveau de confiance' : 'Mettre à jour le niveau de confiance'}
      description={individuNom}
      form={form}
      actions={buildActionsEcriture<FormValues>({
        publie,
        publicationBloquee,
        enregistrer: ({ contenu, indice }, statut) => soumettre({ contenu, indice, statut }),
      })}
    >
      <div className="flex flex-col gap-5">
        <div>
          <Text variant="caption" weight="semibold" tone="muted" className="mb-2 block">
            Niveau de confiance
          </Text>
          <Controller
            control={form.control}
            name="indice"
            render={({ field }) => (
              <SelecteurNiveauConfiance
                value={field.value}
                onChange={field.onChange}
                disabled={form.formState.isSubmitting}
              />
            )}
          />
        </div>
        <Controller
          control={form.control}
          name="contenu"
          render={({ field }) => (
            <ChampContenuRiche
              label="Justification"
              aide={aideOf({ publie, publicationBloquee })}
              contenu={field.value}
              onChange={field.onChange}
            />
          )}
        />
      </div>
    </ModaleForm>
  )
}
