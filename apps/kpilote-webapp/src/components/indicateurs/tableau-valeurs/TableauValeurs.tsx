import { type FonctionAgregationAxe } from '@pilote/kpilote-shared/axe'
import { TOUS_ID } from '@pilote/kpilote-shared/modaliteTree'
import { type ValeurAvancementListApiModel } from '@pilote/kpilote-shared/valeurAvancement'
import {
  combinaisonKey,
  explainCellule,
  findContributions,
  resolveCellule,
} from '@pilote/kpilote-shared/valeursCombinaison'
import { Temporal } from '@js-temporal/polyfill'
import { useQueries, useQuery, type UseQueryResult } from '@tanstack/react-query'
import { FormulaBar } from '@pilote/kpilote-ui/FormulaBar'
import { SegmentedControl } from '@pilote/kpilote-ui/SegmentedControl'
import { HTTPError } from 'ky'
import { useMemo, useState } from 'react'

import { FieldIndividuSelect } from '@/components/indicateurs/FieldIndividuSelect'
import { CelluleReference } from '@/components/indicateurs/tableau-valeurs/CelluleReference'
import { ExplicationCellule } from '@/components/indicateurs/tableau-valeurs/ExplicationCellule'
import { TableauCroise } from '@/components/indicateurs/tableau-valeurs/TableauCroise'
import { TableauCroiseControls } from '@/components/indicateurs/tableau-valeurs/TableauCroiseControls'
import { VueLignes } from '@/components/indicateurs/tableau-valeurs/VueLignes'
import { listPrecedentKeys, referenceLinesOf } from '@/lib/axes/explicationCellule'
import {
  groupVisibleIdsByParent,
  type IndividusTree,
  listPathIds,
  listVisibleIndividus,
} from '@/lib/axes/individusTree'
import { type AxeWithModalites } from '@/lib/axes/selection'
import {
  buildSeriesByIndividu,
  buildTableauValeursContext,
  type CelluleCible,
  describeEmptyState,
  DIMENSION_INDIVIDUS,
  hasDimension,
  initialCollapsed,
  initialLayout,
  type Layout,
  listCombinaisonsToRead,
  listLectures,
  listPendingKeys,
  listPeriodesOfIndividus,
  listVisibleModaliteIds,
  modalitesOf,
  resolveLayout,
  resolvePeriode,
  type SeriesByIndividu,
  type TableauEmptyState,
  toggleIn,
} from '@/lib/axes/tableauValeurs'
import { clsxm } from '@/lib/clsxm'
import { formatMonthYearShortFr } from '@/lib/format'
import {
  indicateurValeursByCombinaisonQueryOptions,
  indicateurValeursOfIndividusQueryOptions,
  indicateurValeursQueryOptions,
} from '@/queries/indicateurs'

type View = 'croise' | 'lignes'

const VIEW_OPTIONS = [
  { value: 'croise', label: 'Tableau croisé' },
  { value: 'lignes', label: 'Lignes' },
] as const satisfies ReadonlyArray<{ value: View; label: string }>

const EMPTY_STATE_CLASS: Record<TableauEmptyState['tone'], string> = {
  muted: 'text-text-muted',
  error: 'text-error',
}

const formatPeriode = (periode: string) => formatMonthYearShortFr(Temporal.PlainDate.from(periode))

const errorDetailOf = (error: Error | null): { status: number | null; body: unknown } | null => {
  if (!error) return null
  return error instanceof HTTPError
    ? { status: error.response.status, body: error.data }
    : { status: null, body: null }
}

// Hors du composant : une fonction stable laisse useQueries mémoriser le résultat.
const combineLectures = (results: ReadonlyArray<UseQueryResult<ValeurAvancementListApiModel>>) => ({
  items: results.map((result) => result.data?.items),
  pending: results.map((result) => result.isPending),
  // Tant que rien n'est revenu. Ensuite le tableau s'affiche, et les cellules des lectures en
  // cours attendent seules.
  isPending: results.length > 0 && results.every((result) => result.isPending),
  error: results.find((result) => result.error)?.error ?? null,
})

// Le tableau des valeurs d'un indicateur. La présentation, la disposition et les modalités
// fixées restent en place quand on change d'individu : seules les valeurs changent.
export function TableauValeurs({
  axesDeclares,
  indicateurId,
  individuId,
  referentielIds,
  individusTree,
  nomOfIndividu,
  onIndividuChange,
}: {
  // Dans l'ordre de déclaration sur l'indicateur.
  axesDeclares: ReadonlyArray<AxeWithModalites & { fonction: FonctionAgregationAxe }>
  indicateurId: string
  individuId: string
  referentielIds: ReadonlyArray<string>
  // La hiérarchie des individus qu'on peut mettre en lignes ou en colonnes ; le seul individu
  // choisi quand on ne peut pas les comparer.
  individusTree: IndividusTree
  nomOfIndividu: (individuId: string) => string
  onIndividuChange: (next: { individu: string; referentiel: string }) => void
}) {
  const [view, setView] = useState<View>('croise')
  const [chosenLayout, setChosenLayout] = useState<Layout>(() => initialLayout(axesDeclares.length))
  const canCompareIndividus = individusTree.nodes.size > 1
  const layout = resolveLayout({
    layout: chosenLayout,
    canCompareIndividus,
    axesCount: axesDeclares.length,
  })
  // Individus en lignes ou en colonnes : on lit leurs séries, une combinaison à la fois. Sinon,
  // le cube du seul individu choisi, qui sert aussi la vue en lignes.
  const comparesIndividus =
    view === 'croise' && hasDimension({ layout, dimension: DIMENSION_INDIVIDUS })

  // `useQuery` plutôt que la suspense : la barre du tableau reste affichée pendant la lecture
  // et après un refus de l'API (trop de combinaisons).
  const cube = useQuery({
    ...indicateurValeursByCombinaisonQueryOptions({ indicateurId, individuId }),
    enabled: !comparesIndividus,
  })
  const context = useMemo(
    () => buildTableauValeursContext({ axes: axesDeclares, items: cube.data?.items ?? [] }),
    [axesDeclares, cube.data],
  )
  const { axes, axeIndexByModalite } = context

  const [chosenPeriode, setChosenPeriode] = useState<string | null>(null)
  const [fixedIds, setFixedIds] = useState<ReadonlyArray<string>>(() => axes.map(() => TOUS_ID))
  const [collapsedByAxe, setCollapsedByAxe] = useState<Record<string, ReadonlySet<string>>>(() =>
    Object.fromEntries(axes.map((axe) => [axe.id, initialCollapsed(axe.tree)])),
  )
  const [active, setActive] = useState<CelluleCible | null>(null)

  // L'arbre des individus s'ouvre sur l'individu choisi : lui et ses ancêtres sont dépliés,
  // le reste est replié. `toggledIndividus` garde ce qu'on a déplié ou replié à la main.
  const [toggledIndividus, setToggledIndividus] = useState<ReadonlyMap<string, boolean>>(
    () => new Map(),
  )
  const pathIds = useMemo(
    () => new Set(listPathIds({ tree: individusTree, id: individuId })),
    [individusTree, individuId],
  )
  const individusVisibles = useMemo(
    () =>
      listVisibleIndividus({
        tree: individusTree,
        isOpen: (id) => toggledIndividus.get(id) ?? pathIds.has(id),
      }),
    [individusTree, toggledIndividus, pathIds],
  )

  const [previousIndividuId, setPreviousIndividuId] = useState(individuId)
  if (previousIndividuId !== individuId) {
    setPreviousIndividuId(individuId)
    // La cellule expliquée est celle de l'individu qu'on quitte.
    setActive(null)
    // Le nouvel individu doit se voir : ce qu'on avait replié sur son chemin se rouvre.
    setToggledIndividus((current) => new Map([...current].filter(([id]) => !pathIds.has(id))))
  }

  const lectures = useMemo(() => {
    if (!comparesIndividus) return []
    const headerIdsOf = (axeIndex: number): string[] => {
      const axe = axes[axeIndex]
      if (!axe) return []
      return listVisibleModaliteIds({
        tree: axe.tree,
        collapsed: collapsedByAxe[axe.id] ?? new Set(),
      })
    }
    return listLectures({
      combinaisons: listCombinaisonsToRead({ layout, fixedIds, headerIdsOf }),
      fratries: groupVisibleIdsByParent(individusVisibles),
    })
  }, [comparesIndividus, axes, collapsedByAxe, layout, fixedIds, individusVisibles])
  const lus = useQueries({
    queries: lectures.map((lecture) =>
      indicateurValeursOfIndividusQueryOptions({
        indicateurId,
        individuIds: lecture.individuIds,
        modalites: modalitesOf(lecture.ids),
      }),
    ),
    combine: combineLectures,
  })

  const seriesByIndividu = useMemo<SeriesByIndividu>(() => {
    if (!comparesIndividus) return new Map([[individuId, context.series]])
    return buildSeriesByIndividu(
      lectures.map((lecture, index) => ({ ids: lecture.ids, items: lus.items[index] ?? [] })),
    )
  }, [comparesIndividus, individuId, context.series, lectures, lus.items])
  const pendingKeys = useMemo(
    () => listPendingKeys({ lectures, pending: lus.pending }),
    [lectures, lus.pending],
  )
  const periodes = useMemo(
    () => (comparesIndividus ? listPeriodesOfIndividus(seriesByIndividu) : context.periodes),
    [comparesIndividus, seriesByIndividu, context.periodes],
  )
  const source = comparesIndividus ? lus : cube
  const emptyState = describeEmptyState({
    isPending: source.isPending,
    error: errorDetailOf(source.error),
    periodes,
  })

  const periode = resolvePeriode({ periodes, chosen: chosenPeriode })
  const fixed = useMemo<CelluleCible>(
    () => ({ individu: individuId, ids: fixedIds, periode }),
    [individuId, fixedIds, periode],
  )
  const individuNom = nomOfIndividu(individuId)
  const individu = useMemo(() => ({ id: individuId, nom: individuNom }), [individuId, individuNom])

  const celluleOf = (cible: CelluleCible) =>
    resolveCellule({
      valeurs: seriesByIndividu.get(cible.individu)?.get(combinaisonKey(cible.ids))?.valeurs,
      periode: cible.periode,
    })
  const activeCellule = active ? celluleOf(active) : null
  // Les contributions d'une valeur calculée se lisent à la demande, pour la seule cellule
  // cliquée : sur la série complète de son individu et de sa combinaison.
  const isCalculee = activeCellule?.point?.type === 'derivee'
  const { data: detail } = useQuery({
    ...indicateurValeursQueryOptions(
      indicateurId,
      active?.individu ?? individuId,
      modalitesOf(active?.ids ?? []),
    ),
    enabled: isCalculee,
  })
  const contributions =
    detail && activeCellule?.point
      ? findContributions({ valeurs: detail.items, date: activeCellule.point.date })
      : null
  const explication =
    active && activeCellule
      ? explainCellule({
          cellule: activeCellule,
          ids: active.ids,
          axeIndexByModalite,
          contributions,
        })
      : null
  const precedents = listPrecedentKeys(explication)

  const table =
    view === 'croise' ? (
      <TableauCroise
        axes={axes}
        individus={individusVisibles}
        layout={layout}
        periodes={periodes}
        fixed={fixed}
        collapsedByAxe={collapsedByAxe}
        active={active}
        precedents={precedents}
        pendingKeys={pendingKeys}
        celluleOf={celluleOf}
        nomOfIndividu={nomOfIndividu}
        formatPeriode={formatPeriode}
        onToggle={({ axeId, id }) =>
          setCollapsedByAxe((current) => ({
            ...current,
            [axeId]: toggleIn({ set: current[axeId] ?? new Set(), id }),
          }))
        }
        onToggleIndividu={({ id, isOpen }) =>
          setToggledIndividus((current) => new Map(current).set(id, !isOpen))
        }
        onActivate={setActive}
      />
    ) : (
      <VueLignes key={individuId} context={context} individu={individu} onActivate={setActive} />
    )

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex flex-wrap items-end gap-x-6 gap-y-3 border-b border-border px-6 py-3">
        <SegmentedControl
          aria-label="Présentation des valeurs"
          value={view}
          onValueChange={(next) => {
            setView(next)
            setActive(null)
          }}
          options={VIEW_OPTIONS}
        />
        {/* Toujours là, même quand les individus sont en lignes ou en colonnes : la hiérarchie
            s'ouvre alors sur son individu, mis en avant dans le tableau. */}
        <div className="w-72">
          <FieldIndividuSelect
            referentielIds={referentielIds}
            value={individuId}
            onChange={onIndividuChange}
          />
        </div>
        {view === 'croise' ? (
          <TableauCroiseControls
            axes={axes}
            layout={layout}
            canCompareIndividus={canCompareIndividus}
            periodes={periodes}
            periode={periode}
            fixedIds={fixedIds}
            formatPeriode={formatPeriode}
            onLayoutChange={(next) => {
              setChosenLayout(next)
              setActive(null)
            }}
            onPeriodeChange={(next) => {
              setChosenPeriode(next)
              setActive(null)
            }}
            onFixedChange={({ index, id }) => {
              setActive(null)
              setFixedIds((current) =>
                current.map((fixedId, position) => (position === index ? id : fixedId)),
              )
            }}
          />
        ) : null}
      </div>

      <FormulaBar
        reference={
          active ? (
            <CelluleReference
              lines={referenceLinesOf({
                axes,
                ids: active.ids,
                individuNom: nomOfIndividu(active.individu),
              })}
              periode={formatPeriode(active.periode)}
            />
          ) : (
            'Aucune cellule'
          )
        }
      >
        <ExplicationCellule
          axes={axes}
          explication={explication}
          cellule={activeCellule}
          periode={active?.periode ?? null}
          nomOfIndividu={nomOfIndividu}
        />
      </FormulaBar>

      {emptyState ? (
        <p className={clsxm('p-6 text-sm', EMPTY_STATE_CLASS[emptyState.tone])}>
          {emptyState.text}
        </p>
      ) : (
        table
      )}
    </div>
  )
}
