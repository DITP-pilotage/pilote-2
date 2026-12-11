import { type UniteIndicateurApiModel } from '@pilote/kpilote-shared/indicateur'
import { useSuspenseQueries, useSuspenseQuery } from '@tanstack/react-query'
import { useState } from 'react'

import { GrilleValeurs } from '@/components/grille-valeurs/GrilleValeurs'
import { resolvePeriodRange } from '@/components/indicateurs/evolutionPeriod'
import { type EvolutionSerie } from '@/components/indicateurs/evolutionSeries'
import {
  buildEvolutionLignes,
  listEvolutionColonnes,
} from '@/components/indicateurs/evolutionTable'
import { buildMonthlySeries, monthBoundsOf } from '@/components/indicateurs/MonthlySeries'
import { type AxeWithModalites } from '@/lib/axes/selection'
import { type PositionCellule } from '@/lib/grilleValeurs'
import {
  indicateurTauxProgressionQueryOptions,
  indicateurValeursQueryOptions,
} from '@/queries/indicateurs'

export function IndicateurEvolutionTable({
  indicateurId,
  individuId,
  unite,
  axes,
  series,
}: {
  indicateurId: string
  individuId: string
  unite: UniteIndicateurApiModel | null
  axes: ReadonlyArray<AxeWithModalites>
  series: ReadonlyArray<EvolutionSerie>
}) {
  // Une lecture par combinaison, la même que celle des graphiques : le cache est partagé.
  const valeurs = useSuspenseQueries({
    queries: series.map((serie) =>
      indicateurValeursQueryOptions(indicateurId, individuId, serie.modalites),
    ),
  })
  const { data: taux } = useSuspenseQuery(
    indicateurTauxProgressionQueryOptions(indicateurId, individuId),
  )
  const [selection, setSelection] = useState<PositionCellule>({ ligne: 0, colonne: 0 })

  // Le tableau se parcourt sur tout l'historique : il n'a pas de période.
  const range = resolvePeriodRange({
    period: 'ALL',
    bounds: monthBoundsOf(valeurs.flatMap((result) => result.data.items)),
  })
  const monthlySeries = series.map((serie, index) => ({
    serie,
    monthly: buildMonthlySeries({
      valeurs: valeurs[index]?.data.items ?? [],
      // L'objectif et le taux portent sur « Tous » : on ne les donne pas pour une modalité.
      tauxProgression: serie.modalites.length > 0 ? [] : taux.items,
      range,
    }),
  }))
  const hasObjectif = monthlySeries.some(({ monthly }) =>
    monthly.valeursCible.some((value) => value !== null),
  )
  const colonnes = listEvolutionColonnes({ axes, hasObjectif })
  const lignes = buildEvolutionLignes({
    series: monthlySeries,
    axes,
    unite,
    hasObjectif,
    nombreColonnes: colonnes.length,
  })

  return (
    // Pas plus haut que le graphique : au-delà, la grille défile.
    <div className="flex max-h-[340px] flex-col">
      <GrilleValeurs
        label="Évolution de la valeur"
        colonnes={colonnes}
        lignes={lignes}
        selection={selection}
        onSelect={setSelection}
        emptyMessage="Aucune valeur pour cet individu."
        isFramed={false}
        showRowNumbers={false}
        showSelection={false}
      />
    </div>
  )
}
