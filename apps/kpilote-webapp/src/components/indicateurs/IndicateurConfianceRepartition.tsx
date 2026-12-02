import { pluralize } from '@pilote/kpilote-shared/texte'
import { useSuspenseQueries } from '@tanstack/react-query'

import { CategorieConfiancePill } from '@/components/indicateurs/CategorieConfiancePill'
import { ConfianceIndividusTable } from '@/components/indicateurs/ConfianceIndividusTable'
import {
  buildCompteursConfiance,
  buildIndividusCategories,
  sortIndividusCategories,
} from '@/components/widgets/carteConfiance'
import { hasWidgetRenderer, WidgetRenderer } from '@/components/widgets/WidgetRenderer'
import { derniersNiveauxConfianceIndividusQueryOptions } from '@/queries/derniersNiveauxConfiance'
import { referentielIndividusQueryOptions, referentielQueryOptions } from '@/queries/referentiels'
import { Card } from '@pilote/kpilote-ui/Card'
import { Section } from '@pilote/kpilote-ui/Section'
import { clsxm } from '@pilote/kpilote-ui/clsxm'

export function IndicateurConfianceRepartition({
  indicateurId,
  referentielId,
  individuId,
}: {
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
    <Section tone="plain" title="Niveaux de confiance par individu" description={description}>
      {/* Section enveloppe ses enfants dans un seul bloc : l'espacement se pose ici. */}
      <div className="space-y-6">
        <ul className="flex flex-wrap gap-x-8 gap-y-3">
          {compteurs.map(({ categorie, count }) => (
            <li key={categorie} className="flex items-center gap-2">
              <CategorieConfiancePill categorie={categorie} />
              <span className="text-sm font-bold tabular-nums">{count}</span>
            </li>
          ))}
        </ul>
        {/* Côte à côte quand la largeur le permet, le tableau sous la carte sinon. */}
        <div className={clsxm('grid items-start gap-6', carte && 'lg:grid-cols-2')}>
          {carte ? (
            // min-w-0 : le canvas de la carte ne doit pas élargir la colonne au redimensionnement.
            <Card className="min-w-0">
              <WidgetRenderer
                widget={carte}
                indicateurId={indicateurId}
                referentielId={referentielId}
                colorBy="confiance"
              />
            </Card>
          ) : null}
          <ConfianceIndividusTable
            referentielId={referentielId}
            individuId={individuId}
            individusCategories={sortIndividusCategories(individusCategories)}
          />
        </div>
      </div>
    </Section>
  )
}
