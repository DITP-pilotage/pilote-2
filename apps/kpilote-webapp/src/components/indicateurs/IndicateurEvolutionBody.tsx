import { EmptyState } from '@pilote/kpilote-ui/EmptyState'
import { useSuspenseQueries } from '@tanstack/react-query'
import { type ReactNode } from 'react'

import { type EvolutionSerie } from '@/components/indicateurs/evolutionSeries'
import { EVOLUTION_CHART_HEIGHT } from '@/components/indicateurs/monthlyChartOptions'
import { indicateurValeursQueryOptions } from '@/queries/indicateurs'

// Sans aucune valeur, ni le graphique ni le tableau n'ont rien à montrer : un axe des mois
// vide se lirait comme une valeur nulle. L'état vide prend la place du graphique.
export function IndicateurEvolutionBody({
  indicateurId,
  individuId,
  series,
  children,
}: {
  indicateurId: string
  individuId: string
  series: ReadonlyArray<EvolutionSerie>
  /** Le graphique ou le tableau, quand il y a des valeurs. */
  children: ReactNode
}) {
  // Les lectures du graphique et du tableau : le cache est partagé.
  const valeurs = useSuspenseQueries({
    queries: series.map((serie) =>
      indicateurValeursQueryOptions(indicateurId, individuId, serie.modalites),
    ),
  })
  const hasValeurs = valeurs.some((result) => result.data.items.length > 0)
  if (hasValeurs) return children

  return (
    <div className="flex flex-col" style={{ height: EVOLUTION_CHART_HEIGHT }}>
      <EmptyState
        className="flex-1 justify-center"
        title="Aucune valeur pour cet individu."
        description="Son évolution s'affichera ici dès qu'une valeur sera saisie ou importée."
      />
    </div>
  )
}
