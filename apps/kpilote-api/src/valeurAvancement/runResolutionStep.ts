import { uniq } from 'es-toolkit'

import { type Selection } from '@/axe/modalites'
import { db } from '@/framework/persistence/dbStore'
import { type SaisiesCellule } from '@/valeurAvancement/cellule'
import { buildGrapheCalcul } from '@/valeurAvancement/grapheCalcul'
import {
  groupObservedSelections,
  listObservedSelections,
} from '@/valeurAvancement/observedSelections'
import { type ResolutionStep } from '@/valeurAvancement/planResolution'
import { type Resolution } from '@/valeurAvancement/resolution'
import { computeSerieCellule, type PointInterne } from '@/valeurAvancement/serieCellule'
import { keepWindowPoints } from '@/valeurAvancement/serieWindow'

// Calcule un lot à partir de ses saisies, déjà chargées.
export const runResolutionStep = async ({
  resolution,
  step,
  saisies,
}: {
  resolution: Resolution
  step: ResolutionStep
  saisies: ReadonlyArray<SaisiesCellule>
}): Promise<void> => {
  await loadModalitesOfCombinaisons({ resolution, cellules: saisies })
  await resolveStep({ resolution, step, cellules: saisies })
  for (const enfant of step.forgotten) resolution.seriesByIndividu.delete(enfant.id)
}

// Les modalités des combinaisons qu'on découvre dans les saisies d'un lot (indicateur
// à axes), ajoutées à `modalitesByCombinaison`.
const loadModalitesOfCombinaisons = async ({
  resolution: { axes, modalitesByCombinaison },
  cellules,
}: {
  resolution: Resolution
  cellules: ReadonlyArray<SaisiesCellule>
}): Promise<void> => {
  if (axes.length === 0) return
  const newCombinaisonIds = uniq(cellules.map((cellule) => cellule.combinaisonId)).filter(
    (combinaisonId) => !modalitesByCombinaison.has(combinaisonId),
  )
  if (newCombinaisonIds.length === 0) return

  const rows = await db().combinaisonModalite.findMany({
    where: { combinaisonId: { in: newCombinaisonIds } },
  })
  // La combinaison vide n'a pas de ligne : elle reste sans modalité.
  for (const combinaisonId of newCombinaisonIds) {
    modalitesByCombinaison.set(combinaisonId, new Map())
  }
  for (const row of rows) {
    modalitesByCombinaison.get(row.combinaisonId)?.set(row.axeId, row.modaliteId)
  }
}

// Résout un lot avec le moteur : construit le graphe du lot à partir de ses saisies,
// et garde les séries demandées. Les saisies, le graphe et le cache du moteur partent
// avec le lot.
const resolveStep = async ({
  resolution,
  step: { resolved, kept },
  cellules,
}: {
  resolution: Resolution
  step: ResolutionStep
  cellules: ReadonlyArray<SaisiesCellule>
}): Promise<void> => {
  const { hierarchy, seriesByIndividu } = resolution
  const { graphe, cellule } = buildGrapheCalcul({
    hierarchy,
    cube: resolution.cube,
    cellules,
    modalitesByCombinaison: resolution.modalitesByCombinaison,
    resolvedIndividuIds: new Set(resolved.map((individu) => individu.id)),
  })

  // Le moteur ne redescend pas sous une cellule présente dans son cache : les séries déjà
  // résolues y entrent, et rien n'est chargé sous leurs individus.
  const cache = new Map<string, ReadonlyArray<PointInterne>>()
  for (const individu of resolved) {
    for (const [selection, serie] of seriesByIndividu.get(individu.id) ?? []) {
      cache.set(cellule({ individu, selection }).key, serie)
    }
  }

  const observedBySaisi = groupObservedSelections({ resolution, cellules })
  for (const individu of kept) {
    const series = new Map<Selection, ReadonlyArray<PointInterne>>()
    for (const selection of listObservedSelections({ resolution, individu, observedBySaisi })) {
      const serie = await computeSerieCellule({
        cellule: cellule({ individu, selection }),
        graphe,
        cache,
      })
      series.set(selection, keepWindowPoints({ serie, window: resolution.window }))
    }
    seriesByIndividu.set(individu.id, series)
  }
}
