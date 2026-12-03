import { pluralize } from '@pilote/kpilote-shared/texte'
import { useSuspenseQueries } from '@tanstack/react-query'

import { couleurIndice } from '@/components/commentaires/niveauConfianceAffichage'
import {
  buildCompteursConfiance,
  buildIndividusCategories,
  type CategorieConfiance,
  labelOfCategorie,
  NON_RENSEIGNE,
} from '@/components/widgets/carteConfiance'
import { hasWidgetRenderer, WidgetRenderer } from '@/components/widgets/WidgetRenderer'
import { derniersNiveauxConfianceIndividusQueryOptions } from '@/queries/derniersNiveauxConfiance'
import { referentielIndividusQueryOptions, referentielQueryOptions } from '@/queries/referentiels'
import { Card } from '@pilote/kpilote-ui/Card'
import { Pill } from '@pilote/kpilote-ui/Pill'
import { Section } from '@pilote/kpilote-ui/Section'

const pillClassOf = (categorie: CategorieConfiance): string => {
  if (categorie === NON_RENSEIGNE) return 'bg-surface-muted text-text-muted'
  return couleurIndice(categorie).badge
}

export function IndicateurConfianceRepartition({
  indicateurId,
  referentielId,
}: {
  indicateurId: string
  referentielId: string
}) {
  const [{ data: referentiel }, { data: individus }, { data: niveaux }] = useSuspenseQueries({
    queries: [
      referentielQueryOptions(referentielId),
      referentielIndividusQueryOptions(referentielId),
      derniersNiveauxConfianceIndividusQueryOptions({ indicateurId, referentielId }),
    ],
  })
  const compteurs = buildCompteursConfiance(buildIndividusCategories({ individus, niveaux }))
  // Un référentiel sans carte garde les compteurs, sans bloc vide à la place de la carte.
  const carte = referentiel.widgets.find((widget) => hasWidgetRenderer(widget.type))

  const description = `Dernier niveau de confiance publié des ${individus.length} ${pluralize({
    count: individus.length,
    singular: 'individu',
    plural: 'individus',
  })} du référentiel « ${referentiel.nom} ».`

  return (
    <Section tone="plain" title="Niveaux de confiance par individu" description={description}>
      <ul className="flex flex-wrap gap-x-6 gap-y-2">
        {compteurs.map(({ categorie, count }) => (
          <li key={categorie} className="flex items-center gap-2">
            <Pill className={pillClassOf(categorie)}>{labelOfCategorie(categorie)}</Pill>
            <span className="text-sm font-bold tabular-nums">{count}</span>
          </li>
        ))}
      </ul>
      {carte ? (
        <Card>
          <WidgetRenderer
            widget={carte}
            indicateurId={indicateurId}
            referentielId={referentielId}
            colorBy="confiance"
          />
        </Card>
      ) : null}
    </Section>
  )
}
