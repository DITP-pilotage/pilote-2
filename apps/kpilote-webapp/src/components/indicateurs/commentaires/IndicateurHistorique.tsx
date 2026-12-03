import { type CommentaireApiModel } from '@pilote/kpilote-shared/commentaire'
import { useSuspenseQueries } from '@tanstack/react-query'
import { useState } from 'react'

import { typeAvecNiveauConfiance } from '@/api/commentaires'
import { useCommentaireConfig } from '@/components/commentaires/CommentaireConfigContext'
import {
  BandeauBrouillon,
  type TypeBrouillon,
} from '@/components/indicateurs/commentaires/BandeauBrouillon'
import { FilCommentaireCard } from '@/components/indicateurs/commentaires/FilCommentaireCard'
import {
  buildFilCommentaires,
  buildFiltresFil,
  emptyTitleOfFil,
  FILTRE_TOUS,
  type FiltreFil,
} from '@/components/indicateurs/commentaires/filCommentaires'
import { ModaleCommentaire } from '@/components/indicateurs/commentaires/ModaleCommentaire'
import { ModaleNiveauConfiance } from '@/components/indicateurs/commentaires/ModaleNiveauConfiance'
import { referentielIndividusQueryOptions } from '@/queries/referentiels'
import { Button } from '@pilote/kpilote-ui/Button'
import { EmptyState } from '@pilote/kpilote-ui/EmptyState'
import { Section } from '@pilote/kpilote-ui/Section'
import { SegmentedControl } from '@pilote/kpilote-ui/SegmentedControl'

// La modale ouverte : un niveau de confiance ou un commentaire, nouveau (null),
// brouillon repris ou publié à modifier.
type ModaleOuverte = { kind: TypeBrouillon; commentaire: CommentaireApiModel | null }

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
            <Button type="button" onClick={ouvrirNiveau}>
              Mettre à jour le niveau de confiance
            </Button>
          </div>
        ) : null}
      </div>

      {brouillonConfiance ? (
        <div className="mt-3.5">
          <BandeauBrouillon
            brouillon={brouillonConfiance}
            type="niveau"
            onReprendre={ouvrirNiveau}
          />
        </div>
      ) : null}
      {brouillonCommentaire ? (
        <div className="mt-3.5">
          <BandeauBrouillon
            brouillon={brouillonCommentaire}
            type="commentaire"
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
    </Section>
  )
}
