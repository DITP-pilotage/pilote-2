import {
  type ConfianceSituation,
  type SituationCountsApiModel,
} from '@pilote/kpilote-shared/situation'
import { pluralize } from '@pilote/kpilote-shared/texte'
import { DonutChart } from '@pilote/kpilote-ui/DonutChart'
import { sumBy } from 'es-toolkit'

import { colorOfCategorie } from '@/components/situation-overview/categorieColor'
import { ConfianceLegendRow } from '@/components/situation-overview/ConfianceLegendRow'
import { CATEGORIES_CONFIANCE } from '@/components/widgets/carteConfiance'

export function ConfianceDistribution({
  counts,
  selected,
  onToggle,
}: {
  counts: SituationCountsApiModel
  selected: ReadonlyArray<ConfianceSituation>
  onToggle: (confiance: ConfianceSituation) => void
}) {
  // Les compteurs suivent les alertes sélectionnées : l'anneau se rapporte à leur somme.
  const total = sumBy(CATEGORIES_CONFIANCE, (categorie) => counts.confiances[categorie])
  return (
    <div className="flex flex-col gap-2 rounded-md border border-border bg-surface px-5 pt-3.5 pb-4">
      <h3 className="text-sm font-bold">Indice de confiance</h3>
      <div className="flex flex-col items-center gap-5 sm:flex-row">
        <DonutChart
          className="w-28 shrink-0"
          segments={CATEGORIES_CONFIANCE.map((categorie) => ({
            key: categorie,
            value: counts.confiances[categorie],
            className: colorOfCategorie(categorie).ring,
          }))}
          highlighted={selected}
          center={
            <>
              <span className="text-2xl font-extrabold leading-none tabular-nums">{total}</span>
              <span className="text-xs text-text-muted">
                {pluralize({ count: total, singular: 'indicateur', plural: 'indicateurs' })}
              </span>
            </>
          }
        />
        <div className="flex flex-wrap content-center gap-2">
          {CATEGORIES_CONFIANCE.map((categorie) => (
            <ConfianceLegendRow
              key={categorie}
              categorie={categorie}
              count={counts.confiances[categorie]}
              isSelected={selected.includes(categorie)}
              isDimmed={selected.length > 0 && !selected.includes(categorie)}
              onToggle={() => onToggle(categorie)}
            />
          ))}
        </div>
      </div>
    </div>
  )
}
