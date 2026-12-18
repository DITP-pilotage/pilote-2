import { type DateTrunc } from '@pilote/kpilote-shared/dates'
import { groupBy, uniq } from 'es-toolkit'

import { getEmptyCombinaisonId } from '@/axe/combinaison'
import { loadAxesByIndicateur } from '@/axe/loadAxesIndicateur'
import { type Selection } from '@/axe/modalites'
import { withConcurrency } from '@/framework/concurrency'
import { db } from '@/framework/persistence/dbStore'
import { getValeursTronqueesForIndividus } from '@/generated/prisma/sql'
import {
  assertOneReadingPerIndicateur,
  type IndicateurReading,
  type ReadingsHierarchy,
  sousArbreOf,
} from '@/indicateur/loadIndicateurIndividuContext'
import { toSaisiesCellules } from '@/valeurAvancement/loadSaisiesTronquees'
import { planResolution, type ResolutionStep } from '@/valeurAvancement/planResolution'
import { buildResolution, getSerie, type Resolution } from '@/valeurAvancement/resolution'
import { type PointInterne } from '@/valeurAvancement/resolveSerieNoeud'
import { runResolutionStep } from '@/valeurAvancement/runResolutionStep'

// Une résolution en cours : ses lots, et le rang du prochain.
type Run = {
  reading: IndicateurReading
  resolution: Resolution
  steps: ReadonlyArray<ResolutionStep>
  nextStep: number
}

const NO_SAISIE_KEY = ''
const ALL_COMBINAISONS_KEY = 'ALL'

// Ce qu'une requête de saisies lit pour un lot : les individus saisis et les
// combinaisons visées. Deux lots de même clé se lisent dans la même requête.
const queryKeyOf = ({ resolution, step }: { resolution: Resolution; step: ResolutionStep }) => {
  if (step.saisis.length === 0) return NO_SAISIE_KEY
  const combinaisons = resolution.combinaisonIds?.join(',') ?? ALL_COMBINAISONS_KEY
  return `${combinaisons}|${step.saisis.map((individu) => individu.id).join(',')}`
}

const nextStepOf = (run: Run): ResolutionStep | undefined => run.steps[run.nextStep]

// Les résolutions qui ont encore un lot, regroupées par la requête de ce lot. Chaque
// résolution avance dans son propre ordre ; quand leurs ordres coïncident (même
// hiérarchie, mêmes agrégations), leurs lots se lisent ensemble. Les groupes d'un même
// tour ne partagent aucune résolution : ils se lisent en parallèle.
const nextGroupsOf = (runs: ReadonlyArray<Run>): ReadonlyArray<ReadonlyArray<Run>> => {
  const pending = runs.flatMap((run) => {
    const step = nextStepOf(run)
    return step ? [{ run, key: queryKeyOf({ resolution: run.resolution, step }) }] : []
  })
  return Object.values(groupBy(pending, ({ key }) => key)).map((group) =>
    group.map(({ run }) => run),
  )
}

// Les saisies du prochain lot de chaque résolution du groupe, en une requête.
const loadGroupSaisies = async ({
  group,
  dateTrunc,
  lastPointCount,
}: {
  group: ReadonlyArray<Run>
  dateTrunc: DateTrunc
  lastPointCount: number
}) => {
  const [first] = group
  const step = first ? nextStepOf(first) : undefined
  if (!first || !step || step.saisis.length === 0) return () => []
  const { combinaisonIds } = first.resolution
  const rows = await db().$queryRawTyped(
    getValeursTronqueesForIndividus(
      uniq(group.map((run) => run.reading.indicateurId)),
      step.saisis.map((individu) => individu.id),
      dateTrunc,
      combinaisonIds === null ? null : [...combinaisonIds],
      lastPointCount,
    ),
  )
  const rowsByIndicateur = groupBy(rows, (row) => row.indicateurId)
  return (indicateurId: string) => rowsByIndicateur[indicateurId] ?? []
}

// Le prochain lot de chaque résolution du groupe, sur des saisies lues en une requête.
const runGroupStep = async ({
  group,
  dateTrunc,
  lastPointCount,
}: {
  group: ReadonlyArray<Run>
  dateTrunc: DateTrunc
  lastPointCount: number
}): Promise<void> => {
  const rowsOf = await loadGroupSaisies({ group, dateTrunc, lastPointCount })
  for (const run of group) {
    const step = nextStepOf(run)
    if (!step) continue
    await runResolutionStep({
      resolution: run.resolution,
      step,
      saisies: toSaisiesCellules({
        rows: rowsOf(run.reading.indicateurId),
        dateByIso: run.resolution.dateByIso,
      }),
    })
    run.nextStep += 1
  }
}

// Les N derniers points de la série de chaque indicateur sur son individu lu, par id
// d'indicateur ; une série vide sans valeur. Un indicateur ne se lit qu'une fois.
//
// Même calcul que `loadResolveSerieContext` pour chacun, mais une seule lecture : la
// hiérarchie fournie par l'appelant, les axes en deux requêtes pour tous, puis les lots
// de tous les indicateurs déroulés ensemble, tour par tour. À chaque tour, une requête
// par fratrie pour tous ceux qui la lisent à ce tour, et les requêtes du tour en
// parallèle (`withConcurrency`). Des indicateurs de même hiérarchie et mêmes
// agrégations lisent leurs fratries aux mêmes tours, donc ensemble ; une fratrie lue à
// des tours différents (individus lus différents) se relit à chacun.
export const loadLastPointsByIndicateur = async ({
  readings,
  hierarchy,
  dateTrunc,
  lastPointCount,
}: {
  readings: ReadonlyArray<IndicateurReading>
  hierarchy: ReadingsHierarchy
  dateTrunc: DateTrunc
  lastPointCount: number
}): Promise<ReadonlyMap<string, ReadonlyArray<PointInterne>>> => {
  assertOneReadingPerIndicateur(readings)
  if (readings.length === 0) return new Map()
  const [axesByIndicateur, emptyCombinaisonId] = await Promise.all([
    loadAxesByIndicateur(readings.map((reading) => reading.indicateurId)),
    getEmptyCombinaisonId(),
  ])

  const window = { type: 'LAST', count: lastPointCount } as const
  // La marginale de chaque axe.
  const selection: Selection = new Map()
  const runs: Run[] = readings.map((reading) => {
    const { enfantsByParent } = sousArbreOf({ hierarchy, individu: reading.individu })
    const axes = axesByIndicateur.get(reading.indicateurId)
    const resolution = buildResolution({
      indicateurId: reading.indicateurId,
      individusCibles: [reading.individu],
      dateTrunc,
      selections: [selection],
      window,
      metadata: {
        hierarchy: {
          enfantsByParent,
          fonctionAgregationByReferentiel:
            hierarchy.fonctionsByIndicateur.get(reading.indicateurId) ?? new Map(),
        },
        axes: axes ?? { declarations: [], modalites: [] },
        emptyCombinaisonId: (axes?.declarations.length ?? 0) > 0 ? null : emptyCombinaisonId,
      },
    })
    return {
      reading,
      resolution,
      steps: planResolution({ resolution, individusCibles: [reading.individu] }),
      nextStep: 0,
    }
  })

  for (let groups = nextGroupsOf(runs); groups.length > 0; groups = nextGroupsOf(runs)) {
    await withConcurrency(
      groups.map((group) => () => runGroupStep({ group, dateTrunc, lastPointCount })),
    )
  }

  return new Map(
    runs.map(({ reading: { indicateurId, individu }, resolution }) => [
      indicateurId,
      getSerie({ seriesByIndividu: resolution.seriesByIndividu, individu, selection }),
    ]),
  )
}
