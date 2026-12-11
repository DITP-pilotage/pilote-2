import { useSuspenseQueries } from '@tanstack/react-query'
import { useState } from 'react'

import { typeAvecNiveauConfiance } from '@/api/commentaires'
import { useCommentaireConfig } from '@/components/commentaires/CommentaireConfigContext'
import { BandeauBrouillon } from '@/components/indicateurs/commentaires/BandeauBrouillon'
import { FilCommentaireCard } from '@/components/indicateurs/commentaires/FilCommentaireCard'
import {
  buildFilCommentaires,
  buildFiltresFil,
  emptyTitleOfFil,
  FILTRE_TOUS,
  type FiltreFil,
  filtreShowing,
} from '@/components/indicateurs/commentaires/filCommentaires'
import { useCommentaireFocus } from '@/components/indicateurs/commentaires/CommentaireFocusProvider'
import { useOpenCommentaireModal } from '@/components/indicateurs/commentaires/CommentaireModalProvider'
import { useOpenNiveauConfianceModal } from '@/components/indicateurs/commentaires/NiveauConfianceModalProvider'
import { useAddCommentaire } from '@/components/indicateurs/commentaires/useAddCommentaire'
import { useAddNiveauConfiance } from '@/components/indicateurs/commentaires/useAddNiveauConfiance'
import { referentielIndividusQueryOptions } from '@/queries/referentiels'
import { Button } from '@pilote/kpilote-ui/Button'
import { EmptyState } from '@pilote/kpilote-ui/EmptyState'
import { Section } from '@pilote/kpilote-ui/Section'
import { SegmentedControl } from '@pilote/kpilote-ui/SegmentedControl'

// Historique de l'individu sélectionné : le fil se lit et se filtre, l'écriture
// (nouvel élément, brouillon repris, modification) passe par les modales de la fiche.
export function IndicateurHistorique({
  id,
  referentielId,
  individuId,
}: {
  /** Ancre de la section, visée par la palette ⌘K. */
  id: string
  referentielId: string
  individuId: string
}) {
  const config = useCommentaireConfig()
  const canWrite = config.useCanWrite()
  const [
    { data: individus },
    { data: publiesConfiance },
    { data: publiesCommentaire },
    { data: brouillonConfiance },
    { data: brouillonCommentaire },
  ] = useSuspenseQueries({
    queries: [
      referentielIndividusQueryOptions(referentielId),
      config.commentairesPubliesQueryOptions('CONFIANCE'),
      config.commentairesPubliesQueryOptions('DEFAUT'),
      config.brouillonQueryOptions('CONFIANCE'),
      config.brouillonQueryOptions('DEFAUT'),
    ],
  })
  const [filtre, setFiltre] = useState<FiltreFil>(FILTRE_TOUS)
  const { focus, clearFocus } = useCommentaireFocus()
  const addNiveauConfiance = useAddNiveauConfiance()
  const addCommentaire = useAddCommentaire()
  const openNiveauConfianceModal = useOpenNiveauConfianceModal()
  const openCommentaireModal = useOpenCommentaireModal()

  const individuNom = individus.find((candidat) => candidat.id === individuId)?.nom ?? ''
  const publies = [...publiesConfiance, ...publiesCommentaire]
  const shownFiltre = filtreShowing({
    publies,
    filtre,
    commentaireId: focus?.commentaireId ?? null,
  })
  const fil = buildFilCommentaires({ publies, filtre: shownFiltre })

  return (
    <Section
      id={id}
      tone="plain"
      title={individuNom ? `Historique pour ${individuNom}` : 'Historique'}
      description="Niveaux de confiance et commentaires publiés sur cet individu, du plus récent au plus ancien."
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SegmentedControl
          aria-label="Afficher par type"
          value={shownFiltre}
          onValueChange={setFiltre}
          options={buildFiltresFil(publies).map(({ value, label, count }) => ({
            value,
            label: (
              <>
                {label} <span className="text-text-subtle">{count}</span>
              </>
            ),
          }))}
        />
        {/* Un seul bouton plein, celui de l'action principale. */}
        {canWrite ? (
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" type="button" onClick={addCommentaire}>
              Ajouter un commentaire
            </Button>
            <Button type="button" onClick={addNiveauConfiance}>
              Ajouter un niveau de confiance
            </Button>
          </div>
        ) : null}
      </div>

      {brouillonConfiance ? (
        <div className="mt-3.5">
          <BandeauBrouillon
            brouillon={brouillonConfiance}
            type="niveau"
            onReprendre={addNiveauConfiance}
          />
        </div>
      ) : null}
      {brouillonCommentaire ? (
        <div className="mt-3.5">
          <BandeauBrouillon
            brouillon={brouillonCommentaire}
            type="commentaire"
            onReprendre={addCommentaire}
          />
        </div>
      ) : null}

      {fil.length === 0 ? (
        <div className="mt-3.5">
          <EmptyState title={emptyTitleOfFil({ publies, filtre: shownFiltre })} />
        </div>
      ) : (
        // Un fil séparé par des filets : les entrées ne sont pas des cartes.
        <div className="mt-2 divide-y divide-border-subtle">
          {fil.map((commentaire) => (
            <FilCommentaireCard
              key={commentaire.id}
              commentaire={commentaire}
              focusRequest={focus?.commentaireId === commentaire.id ? focus.request : null}
              onFocusEnd={clearFocus}
              onModifier={() =>
                typeAvecNiveauConfiance(commentaire.type)
                  ? openNiveauConfianceModal(commentaire)
                  : openCommentaireModal(commentaire)
              }
            />
          ))}
        </div>
      )}
    </Section>
  )
}
