import {
  type CommentaireApiModel,
  indicateurIndividuCommentaireTypeSchema,
} from '@pilote/kpilote-shared/commentaire'
import { useSuspenseQuery } from '@tanstack/react-query'
import { Gauge, Pencil } from 'lucide-react'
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
import { Callout } from '@pilote/kpilote-ui/Callout'
import { EmptyState } from '@pilote/kpilote-ui/EmptyState'
import { SegmentedControl } from '@pilote/kpilote-ui/SegmentedControl'
import { Heading, Text } from '@pilote/kpilote-ui/Typography'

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
    <Callout>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span>
          Vous avez {LIBELLE_BROUILLON[type]}, enregistré le{' '}
          {formatDateHeureFr(brouillon.updatedAt)}. Il reste visible par vous seul tant qu'il n'est
          pas publié.
        </span>
        <Button variant="secondary" size="sm" type="button" onClick={onReprendre}>
          Reprendre le brouillon
        </Button>
      </div>
    </Callout>
  )
}

// Historique de l'individu sélectionné : le fil se lit et se filtre, l'écriture
// (nouvel élément, brouillon repris, modification) passe par une modale.
export function IndicateurHistorique({
  referentielId,
  individuId,
}: {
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
    <div className="flex flex-col gap-6">
      <div className="space-y-2">
        <Heading as="h2" size="lg">
          {individuNom ? `Historique pour ${individuNom}` : 'Historique'}
        </Heading>
        <Text tone="muted">
          Niveaux de confiance et commentaires publiés sur cet individu, du plus récent au plus
          ancien.
        </Text>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-4">
        <SegmentedControl
          aria-label="Afficher par type"
          value={filtre}
          onValueChange={setFiltre}
          options={buildFiltresFil(publies)}
        />
        {canWrite ? (
          <div className="flex flex-wrap gap-3">
            <Button variant="secondary" type="button" onClick={ouvrirCommentaire}>
              <Pencil />
              Ajouter un commentaire
            </Button>
            <Button type="button" onClick={ouvrirConfiance}>
              <Gauge />
              Mettre à jour le niveau de confiance
            </Button>
          </div>
        ) : null}
      </div>

      {brouillonConfiance ? (
        <BandeauBrouillon
          brouillon={brouillonConfiance}
          type="CONFIANCE"
          onReprendre={ouvrirConfiance}
        />
      ) : null}
      {brouillonCommentaire ? (
        <BandeauBrouillon
          brouillon={brouillonCommentaire}
          type="DEFAUT"
          onReprendre={ouvrirCommentaire}
        />
      ) : null}

      {fil.length === 0 ? (
        <EmptyState title={emptyTitleOfFil({ publies, filtre })} />
      ) : (
        <div className="flex flex-col gap-4">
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
    </div>
  )
}
