import { pluralize } from '@pilote/kpilote-shared/texte'
import { useSuspenseQueries } from '@tanstack/react-query'

import { CategorieConfiancePill } from '@/components/indicateurs/CategorieConfiancePill'
import { RepartitionConfiance } from '@/components/indicateurs/RepartitionConfiance'
import {
  buildCompteursConfiance,
  buildIndividusCategories,
} from '@/components/widgets/carteConfiance'
import { hasWidgetRenderer, WidgetRenderer } from '@/components/widgets/WidgetRenderer'
import { derniersNiveauxConfianceIndividusQueryOptions } from '@/queries/derniersNiveauxConfiance'
import { referentielIndividusQueryOptions, referentielQueryOptions } from '@/queries/referentiels'
import { Card } from '@pilote/kpilote-ui/Card'
import { Section } from '@pilote/kpilote-ui/Section'
import { clsxm } from '@pilote/kpilote-ui/clsxm'

export function IndicateurConfianceRepartition({
  id,
  indicateurId,
  referentielId,
  individuId,
}: {
  /** Ancre de la section, visée par la palette ⌘K. */
  id: string
  indicateurId: string
  referentielId: string
  individuId: string
}) {
  const [{ data: referentiel }, { data: individus }, { data: niveaux }] = useSuspenseQueries({
    queries: [
      referentielQueryOptions(referentielId),
      referentielIndividusQueryOptions(referentielId),
      derniersNiveauxConfianceIndividusQueryOptions({ indicateurId, referentielId }),
    ],
  })
  const individusCategories = buildIndividusCategories({ individus, niveaux })
  const compteurs = buildCompteursConfiance(individusCategories)
  // Sans carte, les compteurs et le tableau restent, sans bloc vide à la place de la carte.
  const carte = referentiel.widgets.find((widget) => hasWidgetRenderer(widget.type))

  const description = `Dernier niveau de confiance publié des ${individus.length} ${pluralize({
    count: individus.length,
    singular: 'individu',
    plural: 'individus',
  })} du référentiel « ${referentiel.nom} ».`

  return (
    <Section
      id={id}
      tone="plain"
      title="Niveaux de confiance par individu"
      description={description}
    >
      {/* Section enveloppe ses enfants dans un seul bloc : l'espacement se pose ici. */}
      <div className="space-y-3.5">
        <ul className="flex flex-wrap gap-x-5 gap-y-2 text-ui">
          {compteurs.map(({ categorie, count }) => (
            <li key={categorie} className="inline-flex items-center gap-2">
              <CategorieConfiancePill categorie={categorie} />
              {/* Un compteur à zéro s'efface : l'œil va aux niveaux qui ont des individus. */}
              <span
                className={clsxm('font-medium tabular-nums', count === 0 && 'text-text-subtle')}
              >
                {count}
              </span>
            </li>
          ))}
        </ul>
        {/* Comme « Évolution et répartition » : la carte et la répartition côte à côte
            quand la largeur le permet, la répartition sous la carte sinon. */}
        <div className={clsxm('grid grid-cols-1 gap-5', carte && 'lg:grid-cols-2')}>
          {carte ? (
            // min-w-0 : le canvas de la carte ne doit pas élargir la colonne au redimensionnement.
            <Card title="Carte des niveaux de confiance" className="min-w-0">
              <WidgetRenderer
                widget={carte}
                indicateurId={indicateurId}
                referentielId={referentielId}
                individuId={individuId}
                colorBy="confiance"
              />
            </Card>
          ) : null}
          <RepartitionConfiance
            referentielId={referentielId}
            individuId={individuId}
            individusCategories={individusCategories}
            fillHeight={Boolean(carte)}
          />
        </div>
      </div>
    </Section>
  )
}
