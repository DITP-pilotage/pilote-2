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

// Ce qui manque pour publier ; null quand le niveau peut l'être. Un niveau de confiance
// se publie avec sa justification : sans elle, il s'afficherait seul dans la synthèse.
const publicationManqueOf = ({ indice, contenu }: Partial<FormValues>): string | null => {
  if (!indice) return 'Choisissez un niveau de confiance pour publier.'
  if (!contenu?.trim()) return 'Rédigez une justification pour publier.'
  return null
}

const aideOf = ({
  publie,
  publicationManque,
}: {
  publie: boolean
  publicationManque: string | null
}): string | undefined => {
  if (publicationManque) return publicationManque
  if (publie) return undefined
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
  const [indice, contenu] = useWatch({ control: form.control, name: ['indice', 'contenu'] })
  const publie = commentaire?.statut === 'PUBLIE'
  // L'éditeur rend une chaîne vide quand il ne contient aucun texte.
  const publicationManque = publicationManqueOf({ indice, contenu })
  const publicationBloquee = publicationManque !== null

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
          <Text variant="kicker" className="mb-2 block">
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
              aide={aideOf({ publie, publicationManque })}
              contenu={field.value}
              onChange={field.onChange}
            />
          )}
        />
      </div>
    </ModaleForm>
  )
}
