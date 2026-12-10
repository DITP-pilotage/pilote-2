import { TOUS_ID } from '@pilote/kpilote-shared/modaliteTree'
import { FieldSelect } from '@pilote/kpilote-ui/FieldSelect'

import { FixedAxeSelect } from '@/components/indicateurs/tableau-valeurs/FixedAxeSelect'
import {
  type AxeTableau,
  DIMENSION_INDIVIDUS,
  DIMENSION_PERIODES,
  hasDimension,
  type Layout,
  parseDimension,
  withColumns,
  withRows,
} from '@/lib/axes/tableauValeurs'

// Ce que montre le tableau croisé : la dimension en lignes et celle en colonnes (individus,
// périodes ou un axe), puis la valeur de chaque dimension laissée hors du tableau : la période,
// la modalité de chaque axe. L'individu fixé se choisit dans le sélecteur voisin.
export function TableauCroiseControls({
  axes,
  layout,
  canCompareIndividus,
  periodes,
  periode,
  fixedIds,
  formatPeriode,
  onLayoutChange,
  onPeriodeChange,
  onFixedChange,
}: {
  axes: ReadonlyArray<AxeTableau>
  layout: Layout
  canCompareIndividus: boolean
  periodes: ReadonlyArray<string>
  periode: string
  fixedIds: ReadonlyArray<string>
  formatPeriode: (periode: string) => string
  onLayoutChange: (layout: Layout) => void
  onPeriodeChange: (periode: string) => void
  onFixedChange: (change: { index: number; id: string }) => void
}) {
  const dimensionOptions = [
    ...(canCompareIndividus ? [{ value: DIMENSION_INDIVIDUS, label: 'Individus' }] : []),
    { value: DIMENSION_PERIODES, label: 'Périodes' },
    ...axes.map((axe, index) => ({ value: String(index), label: `Axe ${index + 1} · ${axe.nom}` })),
  ]
  // Un seul individu et pas d'axe : il n'y a qu'une disposition possible.
  const canChooseLayout = dimensionOptions.length > 1
  const fixedAxes = axes
    .map((axe, index) => ({ axe, index }))
    .filter(({ index }) => !hasDimension({ layout, dimension: index }))
  return (
    <>
      {canChooseLayout ? (
        <>
          <div className="w-56">
            <FieldSelect
              label="Lignes"
              value={String(layout.rows)}
              onValueChange={(value) =>
                onLayoutChange(withRows({ layout, dimension: parseDimension(value) }))
              }
              options={dimensionOptions}
            />
          </div>
          <div className="w-56">
            <FieldSelect
              label="Colonnes"
              value={String(layout.columns)}
              onValueChange={(value) =>
                onLayoutChange(withColumns({ layout, dimension: parseDimension(value) }))
              }
              options={dimensionOptions}
            />
          </div>
        </>
      ) : null}
      {hasDimension({ layout, dimension: DIMENSION_PERIODES }) ? null : (
        <div className="w-44">
          <FieldSelect
            label="Période"
            value={periode}
            onValueChange={onPeriodeChange}
            options={periodes.toReversed().map((date) => ({
              value: date,
              label: formatPeriode(date),
            }))}
          />
        </div>
      )}
      {fixedAxes.map(({ axe, index }) => (
        <FixedAxeSelect
          key={axe.id}
          axe={axe}
          index={index}
          value={fixedIds[index] ?? TOUS_ID}
          onChange={(id) => onFixedChange({ index, id })}
        />
      ))}
    </>
  )
}
