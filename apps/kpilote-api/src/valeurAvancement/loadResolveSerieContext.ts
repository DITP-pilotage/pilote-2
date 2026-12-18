import { type DateTrunc } from '@pilote/kpilote-shared/dates'

import { getEmptyCombinaisonId } from '@/axe/combinaison'
import { type AxesIndicateur, loadAxesIndicateur } from '@/axe/loadAxesIndicateur'
import { type Selection } from '@/axe/modalites'
import { loadFonctionsAgregation, loadSousArbre } from '@/indicateur/loadIndicateurIndividuContext'
import { type IndividuRef } from '@/individu/individuRef'
import { loadSaisiesTronquees } from '@/valeurAvancement/loadSaisiesTronquees'
import { planResolution } from '@/valeurAvancement/planResolution'
import {
  buildResolution,
  getSerie,
  type ResolutionMetadata,
  type SeriesBySelection,
} from '@/valeurAvancement/resolution'
import { runResolutionStep } from '@/valeurAvancement/runResolutionStep'
import { type PointInterne } from '@/valeurAvancement/serieCellule'
import { type SerieWindow } from '@/valeurAvancement/serieWindow'

// Son test la lit depuis ce fichier.
export { keepLastPoints } from '@/valeurAvancement/serieWindow'

// Les lectures de séries d'un indicateur : série entière, derniers points, premier point, ou
// plusieurs sélections d'un même individu. Toutes passent par `resolveSeries`, qui déroule le
// plan des lots (`planResolution`) et calcule chacun (`runResolutionStep`).

export type SerieContext = {
  // Série d'un individu cible sur la sélection demandée ; vide s'il n'a aucune valeur.
  serieOf: (individu: IndividuRef) => ReadonlyArray<PointInterne>
  allNodes: Map<string, IndividuRef>
}

type ResolveSeriesParams = {
  indicateurId: string
  individusCibles: ReadonlyArray<IndividuRef>
  dateTrunc: DateTrunc
  // Déjà chargés par l'appelant qui en avait besoin avant le calcul, pour ne pas les relire.
  axes?: AxesIndicateur
}

// Sans sélection, la marginale de chaque axe.
type SelectionParams = { selection?: Selection }

const loadResolutionMetadata = async ({
  indicateurId,
  individusCibles,
  axes,
}: {
  indicateurId: string
  individusCibles: ReadonlyArray<IndividuRef>
  axes: AxesIndicateur | undefined
}): Promise<ResolutionMetadata & { allNodes: Map<string, IndividuRef> }> => {
  const [{ allNodes, enfantsByParent }, fonctionAgregationByReferentiel, axesIndicateur] =
    await Promise.all([
      loadSousArbre(individusCibles),
      loadFonctionsAgregation(indicateurId),
      axes ?? loadAxesIndicateur(indicateurId),
    ])
  const emptyCombinaisonId =
    axesIndicateur.declarations.length > 0 ? null : await getEmptyCombinaisonId()
  return {
    allNodes,
    hierarchy: { enfantsByParent, fonctionAgregationByReferentiel },
    axes: axesIndicateur,
    emptyCombinaisonId,
  }
}

// Résout les séries d'un ensemble d'individus cibles, sur une sélection, avec
// le moteur (`buildGrapheCalcul` + `computeSerieCellule`), lot après lot
// (`planResolution`).
//
// `window` : les points demandés. Une lecture limitée reste juste parce que les
// extrémités d'une cellule dérivée ne dépendent que des extrémités de ses enfants,
// cf. `loadResolveSerieContext` et `loadFirstPoints`.
const resolveSeries = async ({
  indicateurId,
  individusCibles,
  dateTrunc,
  axes,
  selections,
  window,
}: ResolveSeriesParams & { selections: ReadonlyArray<Selection>; window: SerieWindow }): Promise<{
  seriesByIndividu: ReadonlyMap<string, SeriesBySelection>
  allNodes: Map<string, IndividuRef>
}> => {
  const metadata = await loadResolutionMetadata({ indicateurId, individusCibles, axes })
  const resolution = buildResolution({
    indicateurId,
    individusCibles,
    dateTrunc,
    selections,
    window,
    metadata,
  })
  for (const step of planResolution({ resolution, individusCibles })) {
    const saisies = await loadSaisiesTronquees({
      indicateurId,
      individuIds: step.saisis.map((individu) => individu.id),
      dateTrunc,
      combinaisonIds: resolution.combinaisonIds,
      window,
      dateByIso: resolution.dateByIso,
    })
    await runResolutionStep({ resolution, step, saisies })
  }
  return { seriesByIndividu: resolution.seriesByIndividu, allNodes: metadata.allNodes }
}

// Séries des individus cibles.
//
// `lastPointCount` : nombre de derniers points à rendre par cible, null pour
// la série entière. Les N derniers points d'une cellule dérivée ne dépendent que des
// N derniers points de ses enfants (le report prend la dernière valeur connue
// de chaque enfant), donc on ne charge que les N dernières saisies par cellule.
export const loadResolveSerieContext = async ({
  lastPointCount = null,
  selection = new Map(),
  ...params
}: ResolveSeriesParams &
  SelectionParams & { lastPointCount?: number | null }): Promise<SerieContext> => {
  const { seriesByIndividu, allNodes } = await resolveSeries({
    ...params,
    selections: [selection],
    window: lastPointCount === null ? { type: 'ALL' } : { type: 'LAST', count: lastPointCount },
  })
  return {
    serieOf: (individu) => getSerie({ seriesByIndividu, individu, selection }),
    allNodes,
  }
}

// Séries entières d'un individu sur plusieurs sélections, dans l'ordre des
// sélections demandées ; une série vide pour une sélection sans valeur.
//
// Une seule résolution pour toutes : chaque fratrie n'est chargée qu'une fois, et
// une cellule que plusieurs sélections partagent ne se calcule qu'une fois.
export const loadSeriesBySelection = async ({
  individu,
  selections,
  ...params
}: Omit<ResolveSeriesParams, 'individusCibles'> & {
  individu: IndividuRef
  selections: ReadonlyArray<Selection>
}): Promise<ReadonlyArray<ReadonlyArray<PointInterne>>> => {
  const { seriesByIndividu } = await resolveSeries({
    ...params,
    individusCibles: [individu],
    selections,
    window: { type: 'ALL' },
  })
  return selections.map((selection) => getSerie({ seriesByIndividu, individu, selection }))
}

// Premier point de la série entière de chaque individu cible, par id d'individu ;
// un individu sans valeur est absent.
//
// Une lecture à part de celle des derniers points : seul qui en a besoin la
// paie, et les deux se lancent en parallèle. Le premier point d'une cellule dérivée ne
// dépend que du premier point de ses enfants (le plus ancien bucket connu, et
// les enfants renseignés à ce bucket), donc on ne charge que la première saisie
// de chaque cellule.
export const loadFirstPoints = async ({
  selection = new Map(),
  ...params
}: ResolveSeriesParams & SelectionParams): Promise<ReadonlyMap<string, PointInterne>> => {
  const { seriesByIndividu } = await resolveSeries({
    ...params,
    selections: [selection],
    window: { type: 'FIRST' },
  })
  const firstPointByIndividu = new Map<string, PointInterne>()
  for (const cible of params.individusCibles) {
    const firstPoint = getSerie({ seriesByIndividu, individu: cible, selection }).at(0)
    if (firstPoint) firstPointByIndividu.set(cible.id, firstPoint)
  }
  return firstPointByIndividu
}
