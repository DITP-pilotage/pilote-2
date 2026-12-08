import { zodResolver } from '@hookform/resolvers/zod'
import { type CommentaireApiModel } from '@pilote/kpilote-shared/commentaire'
import { Controller, useForm } from 'react-hook-form'
import { z } from 'zod'

import { buildActionsEcriture } from '@/components/indicateurs/commentaires/actionsEcriture'
import { ChampContenuRiche } from '@/components/indicateurs/commentaires/ChampContenuRiche'
import { useSoumettreCommentaire } from '@/components/indicateurs/commentaires/useSoumettreCommentaire'
import { ModaleForm } from '@pilote/kpilote-ui/ModaleForm'

const formSchema = z.object({ contenu: z.string() })
type FormValues = z.infer<typeof formSchema>

const titreOf = (commentaire: CommentaireApiModel | null): string => {
  if (!commentaire) return 'Ajouter un commentaire'
  if (commentaire.statut === 'PUBLIE') return 'Modifier le commentaire'
  return 'Reprendre le brouillon de commentaire'
}

export function ModaleCommentaire({
  commentaire,
  individuNom,
  onClose,
}: {
  /** Brouillon ou commentaire publié ; null pour en ajouter un. */
  commentaire: CommentaireApiModel | null
  individuNom: string
  onClose: () => void
}) {
  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: { contenu: commentaire?.contenu ?? '' },
  })
  const { soumettre, isPending } = useSoumettreCommentaire({ commentaire, onEnregistre: onClose })
  const publie = commentaire?.statut === 'PUBLIE'

  return (
    <ModaleForm
      open
      onClose={onClose}
      titre={titreOf(commentaire)}
      description={individuNom}
      form={form}
      pending={isPending}
      actions={buildActionsEcriture<FormValues>({
        publie,
        publicationBloquee: false,
        enregistrer: ({ contenu }, statut) => soumettre({ contenu, statut }),
      })}
    >
      <Controller
        control={form.control}
        name="contenu"
        render={({ field }) => (
          <ChampContenuRiche
            label="Commentaire"
            aide={publie ? undefined : "Visible par vous seul tant qu'il n'est pas publié."}
            contenu={field.value}
            onChange={field.onChange}
          />
        )}
      />
    </ModaleForm>
  )
}
