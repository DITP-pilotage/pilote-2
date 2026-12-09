import { type UniteIndicateurApiModel } from '@pilote/kpilote-shared/indicateur'
import { Card } from '@pilote/kpilote-ui/Card'
import { Text } from '@pilote/kpilote-ui/Typography'
import { useSuspenseQuery } from '@tanstack/react-query'
import { Suspense, useDeferredValue, useState } from 'react'

import { EvolutionDecompositionControl } from '@/components/indicateurs/EvolutionDecompositionControl'
import {
  DEFAULT_EVOLUTION_PERIOD,
  type EvolutionPeriod,
} from '@/components/indicateurs/evolutionPeriod'
import { EvolutionPeriodControl } from '@/components/indicateurs/EvolutionPeriodControl'
import { listEvolutionSeries } from '@/components/indicateurs/evolutionSeries'
import { IndicateurEvolutionBody } from '@/components/indicateurs/IndicateurEvolutionBody'
import { IndicateurEvolutionChart } from '@/components/indicateurs/IndicateurEvolutionChart'
import { EVOLUTION_CHART_HEIGHT } from '@/components/indicateurs/monthlyChartOptions'
import { buildDecomposition } from '@/lib/axes/decomposition'
import { type AxeWithModalites, type SelectionModalites } from '@/lib/axes/selection'
import { clsxm } from '@/lib/clsxm'
import { referentielIndividusQueryOptions } from '@/queries/referentiels'

// Barre d'outils : quelles données (décomposition, période), au-dessus du graphique.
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
  const [showEnsemble, setShowEnsemble] = useState(true)
  const [period, setPeriod] = useState<EvolutionPeriod>(DEFAULT_EVOLUTION_PERIOD)

  // Une décomposition se charge en arrière-plan : le graphique et la période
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

  const chart = (
    <IndicateurEvolutionChart
      indicateurId={indicateurId}
      individuId={individuId}
      unite={unite}
      modalites={modalites}
      legend={legend}
      showEnsemble={shownShowEnsemble}
      decomposition={decomposition}
      period={period}
      onPeriodChange={setPeriod}
    />
  )

  return (
    <Card
      title={individuNom ? `Évolution de la valeur pour ${individuNom}` : 'Évolution de la valeur'}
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
          <div className="ml-auto">
            {/* La plage se lit sur les valeurs : sans elles, on n'affiche pas encore la
            période plutôt qu'une plage fausse. */}
            <Suspense fallback={<div className="h-8" />}>
              <EvolutionPeriodControl
                indicateurId={indicateurId}
                individuId={individuId}
                series={series}
                period={period}
                onPeriodChange={setPeriod}
              />
            </Suspense>
          </div>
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
              {chart}
            </IndicateurEvolutionBody>
          </Suspense>
        </div>
      </div>
    </Card>
  )
}
