import {
  type CommentaireApiModel,
  indicateurIndividuCommentaireTypeSchema,
} from '@pilote/kpilote-shared/commentaire'
import { useSuspenseQuery } from '@tanstack/react-query'
import { useState } from 'react'

import { type IndicateurIndividuCommentaireType } from '@/api/commentaires'
import { useCommentaireConfig } from '@/components/commentaires/CommentaireConfigContext'
import {
  buildFilCommentaires,
  buildFiltresFil,
  emptyTitleOfFil,
  FILTRE_TOUS,
  type FiltreFil,
} from '@/components/indicateurs/commentaires/filCommentaires'
import { FilCommentaireCard } from '@/components/indicateurs/commentaires/FilCommentaireCard'
import {
  type CibleModale,
  IndicateurCommentaireModale,
} from '@/components/indicateurs/commentaires/IndicateurCommentaireModale'
import { formatDateHeureFr } from '@/lib/format'
import { referentielIndividusQueryOptions } from '@/queries/referentiels'
import { Button } from '@pilote/kpilote-ui/Button'
import { EmptyState } from '@pilote/kpilote-ui/EmptyState'
import { Section } from '@pilote/kpilote-ui/Section'
import { SegmentedControl } from '@pilote/kpilote-ui/SegmentedControl'

const LIBELLE_BROUILLON: Record<IndicateurIndividuCommentaireType, string> = {
  CONFIANCE: 'un brouillon de niveau de confiance',
  DEFAUT: 'un brouillon de commentaire',
}

function BandeauBrouillon({
  brouillon,
  type,
  onReprendre,
}: {
  brouillon: CommentaireApiModel
  type: IndicateurIndividuCommentaireType
  onReprendre: () => void
}) {
  return (
    // Une ligne discrète : le brouillon se signale sans concurrencer l'action principale.
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5 rounded-lg border border-border bg-surface-muted py-2.5 pl-3.5 pr-3 text-[13px] leading-[18px] text-text">
      <span className="min-w-[280px] flex-1">
        Vous avez {LIBELLE_BROUILLON[type]}, enregistré le {formatDateHeureFr(brouillon.updatedAt)}.
        Il reste visible par vous seul tant qu'il n'est pas publié.
      </span>
      <Button variant="secondary" type="button" onClick={onReprendre}>
        Reprendre le brouillon
      </Button>
    </div>
  )
}

// Historique de l'individu sélectionné : le fil se lit et se filtre, l'écriture
// (nouvel élément, brouillon repris, modification) passe par une modale.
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
  const { data: individus } = useSuspenseQuery(referentielIndividusQueryOptions(referentielId))
  const { data: publiesConfiance } = useSuspenseQuery(
    config.commentairesPubliesQueryOptions('CONFIANCE'),
  )
  const { data: publiesCommentaire } = useSuspenseQuery(
    config.commentairesPubliesQueryOptions('DEFAUT'),
  )
  const { data: brouillonConfiance } = useSuspenseQuery(config.brouillonQueryOptions('CONFIANCE'))
  const { data: brouillonCommentaire } = useSuspenseQuery(config.brouillonQueryOptions('DEFAUT'))
  const [filtre, setFiltre] = useState<FiltreFil>(FILTRE_TOUS)
  const [cible, setCible] = useState<CibleModale | null>(null)

  const individuNom = individus.find((candidat) => candidat.id === individuId)?.nom ?? ''
  const publies = [...publiesConfiance, ...publiesCommentaire]
  const fil = buildFilCommentaires({ publies, filtre })
  // Un brouillon en cours se reprend : on n'en ouvre pas un second du même type.
  const ouvrirConfiance = () =>
    setCible({ type: 'CONFIANCE', commentaire: brouillonConfiance ?? null })
  const ouvrirCommentaire = () =>
    setCible({ type: 'DEFAUT', commentaire: brouillonCommentaire ?? null })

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
          value={filtre}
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
            <Button variant="secondary" type="button" onClick={ouvrirCommentaire}>
              Ajouter un commentaire
            </Button>
            <Button type="button" onClick={ouvrirConfiance}>
              Mettre à jour le niveau de confiance
            </Button>
          </div>
        ) : null}
      </div>

      {brouillonConfiance ? (
        <div className="mt-3.5">
          <BandeauBrouillon
            brouillon={brouillonConfiance}
            type="CONFIANCE"
            onReprendre={ouvrirConfiance}
          />
        </div>
      ) : null}
      {brouillonCommentaire ? (
        <div className="mt-3.5">
          <BandeauBrouillon
            brouillon={brouillonCommentaire}
            type="DEFAUT"
            onReprendre={ouvrirCommentaire}
          />
        </div>
      ) : null}

      {fil.length === 0 ? (
        <div className="mt-3.5">
          <EmptyState title={emptyTitleOfFil({ publies, filtre })} />
        </div>
      ) : (
        // Un fil séparé par des filets : les entrées ne sont pas des cartes.
        <div className="mt-2 divide-y divide-border-subtle">
          {fil.map((commentaire) => (
            <FilCommentaireCard
              key={commentaire.id}
              commentaire={commentaire}
              onModifier={() =>
                setCible({
                  type: indicateurIndividuCommentaireTypeSchema.parse(commentaire.type),
                  commentaire,
                })
              }
            />
          ))}
        </div>
      )}

      <IndicateurCommentaireModale
        cible={cible}
        individuNom={individuNom}
        onClose={() => setCible(null)}
      />
    </Section>
  )
}
