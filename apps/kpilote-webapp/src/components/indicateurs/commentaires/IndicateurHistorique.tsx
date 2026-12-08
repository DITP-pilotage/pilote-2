import { type CommentaireApiModel } from '@pilote/kpilote-shared/commentaire'
import { useSuspenseQueries } from '@tanstack/react-query'
import { Gauge, Pencil } from 'lucide-react'
import { useState } from 'react'

import { typeAvecNiveauConfiance } from '@/api/commentaires'
import { useCommentaireConfig } from '@/components/commentaires/CommentaireConfigContext'
import {
  buildFilCommentaires,
  buildFiltresFil,
  emptyTitleOfFil,
  FILTRE_TOUS,
  type FiltreFil,
} from '@/components/indicateurs/commentaires/filCommentaires'
import {
  BandeauBrouillon,
  type TypeBrouillon,
} from '@/components/indicateurs/commentaires/BandeauBrouillon'
import { FilCommentaireCard } from '@/components/indicateurs/commentaires/FilCommentaireCard'
import { ModaleCommentaire } from '@/components/indicateurs/commentaires/ModaleCommentaire'
import { ModaleNiveauConfiance } from '@/components/indicateurs/commentaires/ModaleNiveauConfiance'
import { referentielIndividusQueryOptions } from '@/queries/referentiels'
import { Button } from '@pilote/kpilote-ui/Button'
import { EmptyState } from '@pilote/kpilote-ui/EmptyState'
import { SegmentedControl } from '@pilote/kpilote-ui/SegmentedControl'
import { Heading, Text } from '@pilote/kpilote-ui/Typography'

// La modale ouverte : un niveau de confiance ou un commentaire, nouveau (null),
// brouillon repris ou publié à modifier.
type ModaleOuverte = { kind: TypeBrouillon; commentaire: CommentaireApiModel | null }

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
  const [modale, setModale] = useState<ModaleOuverte | null>(null)

  const individuNom = individus.find((candidat) => candidat.id === individuId)?.nom ?? ''
  const publies = [...publiesConfiance, ...publiesCommentaire]
  const fil = buildFilCommentaires({ publies, filtre })
  // Un brouillon en cours se reprend : on n'en ouvre pas un second du même type.
  const ouvrirNiveau = () => setModale({ kind: 'niveau', commentaire: brouillonConfiance ?? null })
  const ouvrirCommentaire = () =>
    setModale({ kind: 'commentaire', commentaire: brouillonCommentaire ?? null })
  const fermer = () => setModale(null)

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
            <Button type="button" onClick={ouvrirNiveau}>
              <Gauge />
              Mettre à jour le niveau de confiance
            </Button>
          </div>
        ) : null}
      </div>

      {brouillonConfiance ? (
        <BandeauBrouillon brouillon={brouillonConfiance} type="niveau" onReprendre={ouvrirNiveau} />
      ) : null}
      {brouillonCommentaire ? (
        <BandeauBrouillon
          brouillon={brouillonCommentaire}
          type="commentaire"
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
                setModale({
                  kind: typeAvecNiveauConfiance(commentaire.type) ? 'niveau' : 'commentaire',
                  commentaire,
                })
              }
            />
          ))}
        </div>
      )}

      {/* La clé remonte la modale sur une autre cible : son formulaire repart à neuf. */}
      {modale?.kind === 'niveau' ? (
        <ModaleNiveauConfiance
          key={modale.commentaire?.id ?? 'nouveau'}
          commentaire={modale.commentaire}
          individuNom={individuNom}
          onClose={fermer}
        />
      ) : null}
      {modale?.kind === 'commentaire' ? (
        <ModaleCommentaire
          key={modale.commentaire?.id ?? 'nouveau'}
          commentaire={modale.commentaire}
          individuNom={individuNom}
          onClose={fermer}
        />
      ) : null}
    </div>
  )
}
