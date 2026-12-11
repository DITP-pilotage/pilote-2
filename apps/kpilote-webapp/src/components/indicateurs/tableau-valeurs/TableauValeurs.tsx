import { type FonctionAgregationAxe } from '@pilote/kpilote-shared/axe'
import { TOUS_ID } from '@pilote/kpilote-shared/modaliteTree'
import {
  type ValeurAvancementListApiModel,
  type ValeursByIndividuListApiModel,
} from '@pilote/kpilote-shared/valeurAvancement'
import {
  type CelluleValeur,
  combinaisonKey,
  type ContributionsRead,
  explainCellule,
  findContributions,
  resolveCellule,
} from '@pilote/kpilote-shared/valeursCombinaison'
import { Temporal } from '@js-temporal/polyfill'
import { useQueries, useQuery, type UseQueryResult } from '@tanstack/react-query'
import { FormulaBar } from '@pilote/kpilote-ui/FormulaBar'
import { SegmentedControl } from '@pilote/kpilote-ui/SegmentedControl'
import { HTTPError } from 'ky'
import { useCallback, useMemo, useState } from 'react'

import { FieldIndividuSelect } from '@/components/indicateurs/FieldIndividuSelect'
import { CelluleReference } from '@/components/indicateurs/tableau-valeurs/CelluleReference'
import { ExplicationCellule } from '@/components/indicateurs/tableau-valeurs/ExplicationCellule'
import { LignesView } from '@/components/indicateurs/tableau-valeurs/LignesView'
import { TableauCroise } from '@/components/indicateurs/tableau-valeurs/TableauCroise'
import { TableauCroiseControls } from '@/components/indicateurs/tableau-valeurs/TableauCroiseControls'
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
  type CelluleTarget,
  describeEmptyState,
  DIMENSION_INDIVIDUS,
  hasDimension,
  initialCollapsed,
  initialLayout,
  isCelluleDisplayed,
  type Layout,
  listCombinaisonsToRead,
  listPeriodesOfIndividus,
  listReads,
  listSerieKeysWhere,
  listVisibleModaliteIds,
  modalitesOf,
  resolveLayout,
  resolvePeriode,
  type SeriesByIndividu,
  type TableauEmptyState,
} from '@/lib/axes/tableauValeurs'
import { clsxm } from '@/lib/clsxm'
import { formatMonthYearShortFr } from '@/lib/format'
import { toggleIn } from '@/lib/set'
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
const combineReads = (results: ReadonlyArray<UseQueryResult<ValeursByIndividuListApiModel>>) => ({
  items: results.map((result) => result.data?.items),
  pending: results.map((result) => result.isPending),
  failed: results.map((result) => result.isError),
  isPending: results.some((result) => result.isPending),
  error: results.find((result) => result.error)?.error ?? null,
})

// Où en est la lecture des contributions de la cellule expliquée, quand elle est calculée.
const contributionsReadOf = ({
  detail,
  target,
  cellule,
}: {
  detail: { data: ValeurAvancementListApiModel | undefined; isError: boolean }
  target: CelluleTarget | null
  cellule: CelluleValeur | null
}): ContributionsRead => {
  if (detail.isError) return { status: 'unavailable' }
  if (!detail.data || !target || !cellule?.point) return { status: 'pending' }
  return findContributions({
    valeurs: detail.data.items,
    individu: target.individu,
    date: cellule.point.date,
  })
}

// Le tableau des valeurs d'un indicateur. La présentation, la disposition et les modalités
// fixées restent en place quand on change d'individu : seules les valeurs changent.
export function TableauValeurs({
  declaredAxes,
  indicateurId,
  individuId,
  referentielIds,
  individusTree,
  nomOfIndividu,
  onIndividuChange,
}: {
  // Dans l'ordre de déclaration sur l'indicateur.
  declaredAxes: ReadonlyArray<AxeWithModalites & { fonction: FonctionAgregationAxe }>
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
  const [chosenLayout, setChosenLayout] = useState<Layout>(() => initialLayout(declaredAxes.length))
  const canCompareIndividus = individusTree.nodes.size > 1
  const layout = resolveLayout({
    layout: chosenLayout,
    canCompareIndividus,
    axesCount: declaredAxes.length,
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
    () => buildTableauValeursContext({ axes: declaredAxes, items: cube.data?.items ?? [] }),
    [declaredAxes, cube.data],
  )
  const { axes, axeIndexByModalite } = context

  const [chosenPeriode, setChosenPeriode] = useState<string | null>(null)
  const [fixedIds, setFixedIds] = useState<ReadonlyArray<string>>(() => axes.map(() => TOUS_ID))
  const [collapsedByAxe, setCollapsedByAxe] = useState<Record<string, ReadonlySet<string>>>(() =>
    Object.fromEntries(axes.map((axe) => [axe.id, initialCollapsed(axe.tree)])),
  )
  const [chosenActive, setActive] = useState<CelluleTarget | null>(null)

  // L'arbre des individus s'ouvre sur l'individu choisi : lui et ses ancêtres sont dépliés,
  // le reste est replié. `toggledIndividus` garde ce qu'on a déplié ou replié à la main.
  const [toggledIndividus, setToggledIndividus] = useState<ReadonlyMap<string, boolean>>(
    () => new Map(),
  )
  const pathIds = useMemo(
    () => new Set(listPathIds({ tree: individusTree, id: individuId })),
    [individusTree, individuId],
  )
  const visibleIndividus = useMemo(
    () =>
      listVisibleIndividus({
        tree: individusTree,
        isOpen: (id) => toggledIndividus.get(id) ?? pathIds.has(id),
        pathIds,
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

  // Les modalités affichées d'un axe, dans l'état de son arbre (déplié ou non).
  const headerIdsOf = useCallback(
    (axeIndex: number): string[] => {
      const axe = axes[axeIndex]
      if (!axe) return []
      return listVisibleModaliteIds({
        tree: axe.tree,
        collapsed: collapsedByAxe[axe.id] ?? new Set(),
      })
    },
    [axes, collapsedByAxe],
  )
  const reads = useMemo(() => {
    if (!comparesIndividus) return []
    return listReads({
      combinaisons: listCombinaisonsToRead({ layout, fixedIds, headerIdsOf }),
      siblingGroups: groupVisibleIdsByParent(visibleIndividus),
    })
  }, [comparesIndividus, layout, fixedIds, headerIdsOf, visibleIndividus])
  const readResults = useQueries({
    queries: reads.map((read) =>
      indicateurValeursOfIndividusQueryOptions({
        indicateurId,
        individuIds: read.individuIds,
        modalites: modalitesOf(read.ids),
      }),
    ),
    combine: combineReads,
  })

  const seriesByIndividu = useMemo<SeriesByIndividu>(() => {
    if (!comparesIndividus) return new Map([[individuId, context.series]])
    return buildSeriesByIndividu(
      reads.map((read, index) => ({ ids: read.ids, items: readResults.items[index] ?? [] })),
    )
  }, [comparesIndividus, individuId, context.series, reads, readResults.items])
  // Une lecture en cours ou en échec ne masque pas le tableau : seules ses cellules le disent.
  const pendingKeys = useMemo(
    () => listSerieKeysWhere({ reads, flags: readResults.pending }),
    [reads, readResults.pending],
  )
  const failedKeys = useMemo(
    () => listSerieKeysWhere({ reads, flags: readResults.failed }),
    [reads, readResults.failed],
  )
  const periodes = useMemo(
    () => (comparesIndividus ? listPeriodesOfIndividus(seriesByIndividu) : context.periodes),
    [comparesIndividus, seriesByIndividu, context.periodes],
  )
  const source = comparesIndividus ? readResults : cube
  const emptyState = describeEmptyState({
    isPending: source.isPending,
    error: errorDetailOf(source.error),
    periodes,
  })

  // La cellule expliquée sort du tableau croisé quand on replie sa ligne ou sa colonne : elle
  // n'est alors plus lue, et son explication dirait à tort qu'elle n'a pas de valeur.
  const visibleIndividuIds = useMemo(
    () => new Set(visibleIndividus.map((individu) => individu.id)),
    [visibleIndividus],
  )
  const displayedActiveOf = (): CelluleTarget | null => {
    if (chosenActive === null) return null
    if (view === 'lignes') return chosenActive
    const isDisplayed = isCelluleDisplayed({
      layout,
      target: chosenActive,
      visibleIndividuIds,
      headerIdsOf,
    })
    return isDisplayed ? chosenActive : null
  }
  const active = displayedActiveOf()

  const periode = resolvePeriode({ periodes, chosen: chosenPeriode })
  const fixed = useMemo<CelluleTarget>(
    () => ({ individu: individuId, ids: fixedIds, periode }),
    [individuId, fixedIds, periode],
  )
  const individuNom = nomOfIndividu(individuId)
  const individu = useMemo(() => ({ id: individuId, nom: individuNom }), [individuId, individuNom])

  const celluleOf = (target: CelluleTarget) =>
    resolveCellule({
      valeurs: seriesByIndividu.get(target.individu)?.get(combinaisonKey(target.ids))?.valeurs,
      periode: target.periode,
    })
  const activeCellule = active ? celluleOf(active) : null
  // Les contributions d'une valeur calculée se lisent à la demande, pour la seule cellule
  // cliquée : sur la série complète de son individu et de sa combinaison.
  const isCalculee = activeCellule?.point?.type === 'derivee'
  const detail = useQuery({
    ...indicateurValeursQueryOptions(
      indicateurId,
      active?.individu ?? individuId,
      modalitesOf(active?.ids ?? []),
    ),
    enabled: isCalculee,
  })
  const explication =
    active && activeCellule
      ? explainCellule({
          cellule: activeCellule,
          ids: active.ids,
          axeIndexByModalite,
          read: contributionsReadOf({ detail, target: active, cellule: activeCellule }),
        })
      : null
  const precedents = listPrecedentKeys(explication)

  const table =
    view === 'croise' ? (
      <TableauCroise
        axes={axes}
        individus={visibleIndividus}
        layout={layout}
        periodes={periodes}
        fixed={fixed}
        collapsedByAxe={collapsedByAxe}
        active={active}
        precedents={precedents}
        pendingKeys={pendingKeys}
        failedKeys={failedKeys}
        celluleOf={celluleOf}
        nomOfIndividu={nomOfIndividu}
        formatPeriode={formatPeriode}
        onToggle={({ axeId, id }) =>
          setCollapsedByAxe((current) => ({
            ...current,
            [axeId]: toggleIn({ set: current[axeId] ?? new Set<string>(), value: id }),
          }))
        }
        onToggleIndividu={({ id, isOpen }) =>
          setToggledIndividus((current) => new Map(current).set(id, !isOpen))
        }
        onActivate={setActive}
      />
    ) : (
      <LignesView key={individuId} context={context} individu={individu} onActivate={setActive} />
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

      {emptyState ? (
        <p className={clsxm('flex-1 p-6 text-sm', EMPTY_STATE_CLASS[emptyState.tone])}>
          {emptyState.text}
        </p>
      ) : (
        table
      )}

      {/* Sous le tableau, hors de la zone qui défile, et plafonnée : l'explication d'un agrégat
          tient parfois sur plusieurs lignes de contributions. Elle ne déplace pas le tableau,
          et défile dans la barre au-delà de sa hauteur. */}
      <FormulaBar
        className="max-h-48 shrink-0 overflow-y-auto border-t border-b-0"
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
    </div>
  )
}
