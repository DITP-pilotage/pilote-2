import { type CommentaireApiModel } from '@pilote/kpilote-shared/commentaire'
import { useSuspenseQuery } from '@tanstack/react-query'
import { useState } from 'react'

import { typeAvecNiveauConfiance } from '@/api/commentaires'
import { CommentaireCard } from '@/components/commentaires/CommentaireCard'
import { useCommentaireConfig } from '@/components/commentaires/CommentaireConfigContext'
import { EditeurCommentaire } from '@/components/commentaires/EditeurCommentaire'
import {
  buildFilCommentaires,
  FILTRE_TOUS,
  type FiltreFil,
  FILTRES_FIL,
} from '@/components/indicateurs/commentaires/filCommentaires'
import { EmptyState } from '@pilote/kpilote-ui/EmptyState'
import { SegmentedControl } from '@pilote/kpilote-ui/SegmentedControl'

function CommentaireDuFil({
  commentaire,
  enEdition,
  onEdit,
  onClose,
}: {
  commentaire: CommentaireApiModel
  enEdition: boolean
  onEdit: () => void
  onClose: () => void
}) {
  const avecNiveauConfiance = typeAvecNiveauConfiance(commentaire.type)
  if (enEdition) {
    return (
      <EditeurCommentaire
        type={commentaire.type}
        commentaire={commentaire}
        avecNiveauConfiance={avecNiveauConfiance}
        onClose={onClose}
      />
    )
  }
  return (
    <CommentaireCard
      commentaire={commentaire}
      avecNiveauConfiance={avecNiveauConfiance}
      onEdit={onEdit}
    />
  )
}

// Niveaux de confiance et commentaires de l'individu dans un même fil. Les
// brouillons de l'utilisateur restent en tête, hors filtre : ils sont en cours.
export function IndicateurFilCommentaires() {
  const config = useCommentaireConfig()
  const { data: publiesConfiance } = useSuspenseQuery(
    config.commentairesPubliesQueryOptions('CONFIANCE'),
  )
  const { data: publiesCommentaire } = useSuspenseQuery(
    config.commentairesPubliesQueryOptions('DEFAUT'),
  )
  const { data: brouillonConfiance } = useSuspenseQuery(config.brouillonQueryOptions('CONFIANCE'))
  const { data: brouillonCommentaire } = useSuspenseQuery(config.brouillonQueryOptions('DEFAUT'))
  const [filtre, setFiltre] = useState<FiltreFil>(FILTRE_TOUS)
  const [editionId, setEditionId] = useState<string | null>(null)

  const brouillons = [brouillonConfiance, brouillonCommentaire].flatMap((brouillon) =>
    brouillon ? [brouillon] : [],
  )
  const fil = buildFilCommentaires({
    publies: [...publiesConfiance, ...publiesCommentaire],
    filtre,
  })

  return (
    <div className="flex flex-col gap-6">
      <SegmentedControl
        aria-label="Afficher par type"
        value={filtre}
        onValueChange={setFiltre}
        options={FILTRES_FIL}
        className="self-start"
      />
      {brouillons.map((brouillon) => (
        <EditeurCommentaire
          key={brouillon.id}
          type={brouillon.type}
          commentaire={brouillon}
          avecNiveauConfiance={typeAvecNiveauConfiance(brouillon.type)}
        />
      ))}
      {fil.length === 0 ? (
        <EmptyState title="Aucun élément publié pour le moment." />
      ) : (
        fil.map((commentaire) => (
          <CommentaireDuFil
            key={commentaire.id}
            commentaire={commentaire}
            enEdition={editionId === commentaire.id}
            onEdit={() => setEditionId(commentaire.id)}
            onClose={() => setEditionId(null)}
          />
        ))
      )}
    </div>
  )
}
