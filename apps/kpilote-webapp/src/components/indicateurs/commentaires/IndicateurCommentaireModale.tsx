import { zodResolver } from '@hookform/resolvers/zod'
import { type CommentaireApiModel } from '@pilote/kpilote-shared/commentaire'
import { type IndiceConfiance, indiceConfianceSchema } from '@pilote/kpilote-shared/niveauConfiance'
import { useSuspenseQuery } from '@tanstack/react-query'
import { Send } from 'lucide-react'
import { Suspense } from 'react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { z } from 'zod'

import { type IndicateurIndividuCommentaireType, typeAvecNiveauConfiance } from '@/api/commentaires'
import { useCommentaireConfig } from '@/components/commentaires/CommentaireConfigContext'
import { SelecteurNiveauConfiance } from '@/components/commentaires/SelecteurNiveauConfiance'
import { EditeurRiche } from '@/components/editeur-riche/EditeurRiche'
import { Button } from '@pilote/kpilote-ui/Button'
import { Modale } from '@pilote/kpilote-ui/Modale'
import { Text } from '@pilote/kpilote-ui/Typography'

/** Ce que la modale écrit : un nouvel élément du type, ou un brouillon ou publié existant. */
export type CibleModale = {
  type: IndicateurIndividuCommentaireType
  commentaire: CommentaireApiModel | null
}

type NiveauCourant = { niveauId: string; indice: IndiceConfiance }

const formSchema = z.object({
  contenu: z.string(),
  indice: indiceConfianceSchema.optional(),
})
type FormValues = z.infer<typeof formSchema>

const titreOf = ({ type, commentaire }: CibleModale): string => {
  const publie = commentaire?.statut === 'PUBLIE'
  if (typeAvecNiveauConfiance(type)) {
    return publie ? 'Modifier le niveau de confiance' : 'Mettre à jour le niveau de confiance'
  }
  if (publie) return 'Modifier le commentaire'
  if (commentaire) return 'Reprendre le brouillon de commentaire'
  return 'Ajouter un commentaire'
}

// L'écriture d'un niveau de confiance ou d'un commentaire se fait ici, plus dans
// le fil : le fil se lit, la modale écrit. Fermée quand `cible` est nulle.
export function IndicateurCommentaireModale({
  cible,
  individuNom,
  onClose,
}: {
  cible: CibleModale | null
  individuNom: string
  onClose: () => void
}) {
  if (!cible) return null
  return (
    <Suspense fallback={null}>
      {/* Une autre cible repart d'un formulaire neuf. */}
      <ModaleChargee
        key={cible.commentaire?.id ?? cible.type}
        cible={cible}
        individuNom={individuNom}
        onClose={onClose}
      />
    </Suspense>
  )
}

function ModaleChargee(props: { cible: CibleModale; individuNom: string; onClose: () => void }) {
  const { commentaire } = props.cible
  if (commentaire && typeAvecNiveauConfiance(props.cible.type)) {
    return <ModaleAvecNiveauExistant {...props} commentaire={commentaire} />
  }
  return <ModaleFormulaire {...props} niveau={undefined} />
}

function ModaleAvecNiveauExistant({
  commentaire,
  ...props
}: {
  cible: CibleModale
  individuNom: string
  onClose: () => void
  commentaire: CommentaireApiModel
}) {
  const { niveauPourCommentaireQueryOptions } = useCommentaireConfig()
  const { data: niveau } = useSuspenseQuery(niveauPourCommentaireQueryOptions(commentaire.id))
  return (
    <ModaleFormulaire
      {...props}
      niveau={niveau ? { niveauId: niveau.id, indice: niveau.indice } : undefined}
    />
  )
}

function ModaleFormulaire({
  cible,
  individuNom,
  niveau,
  onClose,
}: {
  cible: CibleModale
  individuNom: string
  niveau: NiveauCourant | undefined
  onClose: () => void
}) {
  const { type, commentaire } = cible
  const config = useCommentaireConfig()
  const creer = config.useCreerCommentaire(type)
  const modifier = config.useModifierCommentaire(type)
  const { creer: creerNiveau, modifier: modifierNiveau } = config.useEnregistrerNiveauConfiance()
  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: { contenu: commentaire?.contenu ?? '', indice: niveau?.indice },
  })

  const avecNiveau = typeAvecNiveauConfiance(type)
  const publie = commentaire?.statut === 'PUBLIE'
  const enCours =
    form.formState.isSubmitting ||
    creer.isPending ||
    modifier.isPending ||
    creerNiveau.isPending ||
    modifierNiveau.isPending
  const indice = useWatch({ control: form.control, name: 'indice' })
  // La publication exige un niveau côté API.
  const publicationBloquee = avecNiveau && !indice

  // Le niveau n'est enregistré que s'il a changé.
  const persisterNiveau = async ({
    commentaireId,
    indiceChoisi,
  }: {
    commentaireId: string
    indiceChoisi: IndiceConfiance | undefined
  }): Promise<void> => {
    if (!avecNiveau || !indiceChoisi || indiceChoisi === niveau?.indice) return
    if (niveau) {
      await modifierNiveau.mutateAsync({
        niveauConfianceId: niveau.niveauId,
        body: { indice: indiceChoisi },
      })
      return
    }
    await creerNiveau.mutateAsync({ commentaireId, indice: indiceChoisi })
  }

  // Le brouillon n'existe qu'une fois enregistré : ouvrir la modale n'écrit rien.
  const enregistrer = (statut: 'PUBLIE' | undefined) =>
    form.handleSubmit(async (values) => {
      try {
        if (!commentaire && !avecNiveau) {
          await creer.mutateAsync({ type, contenu: values.contenu, statut: statut ?? 'BROUILLON' })
          onClose()
          return
        }
        // Un niveau se rattache à un commentaire : on crée d'abord le brouillon, puis
        // le niveau, et on ne publie qu'ensuite.
        const commentaireId =
          commentaire?.id ??
          (await creer.mutateAsync({ type, contenu: values.contenu, statut: 'BROUILLON' })).id
        await persisterNiveau({ commentaireId, indiceChoisi: values.indice })
        const brouillonDejaAJour = !commentaire && statut === undefined
        if (!brouillonDejaAJour) {
          await modifier.mutateAsync({
            commentaireId,
            body: statut ? { contenu: values.contenu, statut } : { contenu: values.contenu },
          })
        }
        onClose()
      } catch {
        // Les erreurs sont déjà signalées par les toasts des mutations.
      }
    })

  const footer = publie ? (
    <>
      <Button variant="tertiary" type="button" onClick={onClose} disabled={enCours}>
        Annuler
      </Button>
      <Button type="button" onClick={() => void enregistrer(undefined)()} disabled={enCours}>
        Enregistrer
      </Button>
    </>
  ) : (
    <>
      <Button variant="tertiary" type="button" onClick={onClose} disabled={enCours}>
        Annuler
      </Button>
      <Button
        variant="secondary"
        type="button"
        onClick={() => void enregistrer(undefined)()}
        disabled={enCours}
      >
        Enregistrer le brouillon
      </Button>
      <Button
        type="button"
        onClick={() => void enregistrer('PUBLIE')()}
        disabled={enCours || publicationBloquee}
      >
        <Send />
        Publier
      </Button>
    </>
  )

  return (
    <Modale open onClose={onClose} titre={titreOf(cible)} description={individuNom} footer={footer}>
      <div className="flex flex-col gap-5">
        {avecNiveau ? (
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
                  disabled={enCours}
                />
              )}
            />
          </div>
        ) : null}
        <div>
          <Text variant="caption" weight="semibold" tone="muted" className="mb-2 block">
            {avecNiveau ? 'Justification' : 'Commentaire'}
          </Text>
          <Controller
            control={form.control}
            name="contenu"
            render={({ field }) => <EditeurRiche contenu={field.value} onChange={field.onChange} />}
          />
          {/* L'aide vit sous le champ : le pied de la modale ne garde que les boutons. */}
          {publie ? null : (
            <Text variant="caption" tone="muted" className="mt-2 block">
              {publicationBloquee
                ? 'Choisissez un niveau de confiance pour publier.'
                : "Visible par vous seul tant qu'il n'est pas publié."}
            </Text>
          )}
        </div>
      </div>
    </Modale>
  )
}
