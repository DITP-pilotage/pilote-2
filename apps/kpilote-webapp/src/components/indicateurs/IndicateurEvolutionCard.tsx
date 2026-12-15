import { type UniteIndicateurApiModel } from '@pilote/kpilote-shared/indicateur'
import { Card } from '@pilote/kpilote-ui/Card'
import { SegmentedControl } from '@pilote/kpilote-ui/SegmentedControl'
import { Text } from '@pilote/kpilote-ui/Typography'
import { useSuspenseQuery } from '@tanstack/react-query'
import { Suspense, useDeferredValue, useState } from 'react'

import { EvolutionDecompositionControl } from '@/components/indicateurs/EvolutionDecompositionControl'
import { type EvolutionPeriod } from '@/components/indicateurs/evolutionPeriod'
import { EvolutionPeriodControl } from '@/components/indicateurs/EvolutionPeriodControl'
import { listEvolutionSeries } from '@/components/indicateurs/evolutionSeries'
import { listEvolutionTableAxes } from '@/components/indicateurs/evolutionTable'
import { IndicateurEvolutionBody } from '@/components/indicateurs/IndicateurEvolutionBody'
import { IndicateurEvolutionChart } from '@/components/indicateurs/IndicateurEvolutionChart'
import { IndicateurEvolutionTable } from '@/components/indicateurs/IndicateurEvolutionTable'
import { EVOLUTION_CHART_HEIGHT } from '@/components/indicateurs/monthlyChartOptions'
import { buildDecomposition } from '@/lib/axes/decomposition'
import { type AxeWithModalites, type SelectionModalites } from '@/lib/axes/selection'
import { clsxm } from '@/lib/clsxm'
import { referentielIndividusQueryOptions } from '@/queries/referentiels'

const EVOLUTION_VIEWS = ['CHART', 'TABLE'] as const
type EvolutionView = (typeof EVOLUTION_VIEWS)[number]

const EVOLUTION_VIEW_OPTIONS = [
  { value: 'CHART', label: 'Graphique' },
  { value: 'TABLE', label: 'Tableau' },
] as const satisfies ReadonlyArray<{ value: EvolutionView; label: string }>

// En-tête : comment on regarde (graphique ou tableau). Barre d'outils : quelles données
// (la décomposition, commune aux deux vues, et la période du graphique).
export function IndicateurEvolutionCard({
  indicateurId,
  individuId,
  referentielId,
  unite,
  modalites,
  legend,
  axes,
  selection,
  decomposer,
  onDecomposerChange,
}: {
  indicateurId: string
  individuId: string
  referentielId: string
  unite: UniteIndicateurApiModel | null
  modalites: ReadonlyArray<string>
  legend: string | null
  /** Vide pour un indicateur sans axe : pas de « Décomposer par ». */
  axes: ReadonlyArray<AxeWithModalites>
  selection: SelectionModalites
  /** Axe selon lequel décomposer ; ignoré s'il n'est pas déclaré. */
  decomposer: string | undefined
  onDecomposerChange: (axeId: string | undefined) => void
}) {
  // Déjà chargés par la route : la carte ne suspend pas pour son titre.
  const { data: individus } = useSuspenseQuery(referentielIndividusQueryOptions(referentielId))
  const individuNom = individus.find((individu) => individu.id === individuId)?.nom
  const [view, setView] = useState<EvolutionView>('CHART')
  const [showEnsemble, setShowEnsemble] = useState(true)
  // Tant que rien n'est choisi, la période se déduit des valeurs (`resolvePeriod`), que
  // seuls le graphique et le contrôle lisent.
  const [chosenPeriod, setChosenPeriod] = useState<EvolutionPeriod | null>(null)

  // Une décomposition se charge en arrière-plan : le graphique, le tableau et la période
  // restent sur l'affichage précédent, estompé, au lieu de céder la place au chargement
  // et de faire sauter la page. Les contrôles, eux, suivent tout de suite.
  const shownDecomposer = useDeferredValue(decomposer)
  const shownShowEnsemble = useDeferredValue(showEnsemble)
  const isUpdating = shownDecomposer !== decomposer || shownShowEnsemble !== showEnsemble

  const axe = axes.find((candidate) => candidate.id === decomposer)
  const shownAxe = axes.find((candidate) => candidate.id === shownDecomposer)
  const decomposition = shownAxe
    ? { axe: shownAxe, value: buildDecomposition({ axes, selection, axeId: shownAxe.id }) }
    : null
  const series = listEvolutionSeries({
    selection,
    modalites,
    decomposition,
    showEnsemble: shownShowEnsemble,
  })

  const table = (
    // La grille déborde sur le padding latéral et bas de la carte (`px-4`, `pb-2`) : elle
    // va d'un bord à l'autre, sa barre de défilement collée au bord droit. Sa dernière
    // ligne perd son trait du bas, qui doublerait la bordure de la carte.
    <div className="-mx-4 -mb-2 overflow-hidden rounded-b-lg [&_tbody>tr:last-child>td]:border-b-0">
      <IndicateurEvolutionTable
        indicateurId={indicateurId}
        individuId={individuId}
        unite={unite}
        axes={listEvolutionTableAxes({ axes, decomposition })}
        series={series}
      />
    </div>
  )
  const chart = (
    <IndicateurEvolutionChart
      indicateurId={indicateurId}
      individuId={individuId}
      unite={unite}
      modalites={modalites}
      legend={legend}
      showEnsemble={shownShowEnsemble}
      decomposition={decomposition}
      chosenPeriod={chosenPeriod}
    />
  )

  return (
    <Card
      title={individuNom ? `Évolution de la valeur — ${individuNom}` : 'Évolution de la valeur'}
      hint={
        <SegmentedControl
          aria-label="Affichage de l'évolution"
          value={view}
          onValueChange={setView}
          options={EVOLUTION_VIEW_OPTIONS}
        />
      }
      className="min-w-0 pb-2"
    >
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
          {axes.length > 0 ? (
            <EvolutionDecompositionControl
              axes={axes}
              decomposer={axe ?? null}
              onDecomposerChange={onDecomposerChange}
              showEnsemble={showEnsemble}
              onShowEnsembleChange={setShowEnsemble}
            />
          ) : null}
          {/* Le tableau se parcourt sur tout l'historique : la période ne règle que le
              graphique. */}
          {view === 'CHART' ? (
            <div className="ml-auto">
              {/* La plage se lit sur les valeurs : sans elles, on n'affiche pas encore la
                  période plutôt qu'une plage fausse. */}
              <Suspense fallback={<div className="h-8" />}>
                <EvolutionPeriodControl
                  indicateurId={indicateurId}
                  individuId={individuId}
                  series={series}
                  chosenPeriod={chosenPeriod}
                  onPeriodChange={setChosenPeriod}
                />
              </Suspense>
            </div>
          ) : null}
        </div>
        <div className={clsxm('transition-opacity', isUpdating && 'opacity-50')}>
          <Suspense
            fallback={
              // Premier chargement : la place du graphique est réservée.
              <div
                className="flex items-center justify-center"
                style={{ height: EVOLUTION_CHART_HEIGHT }}
              >
                <Text tone="muted">Chargement de l'évolution…</Text>
              </div>
            }
          >
            <IndicateurEvolutionBody
              indicateurId={indicateurId}
              individuId={individuId}
              series={series}
            >
              {view === 'TABLE' ? table : chart}
            </IndicateurEvolutionBody>
          </Suspense>
        </div>
      </div>
    </Card>
  )
}
