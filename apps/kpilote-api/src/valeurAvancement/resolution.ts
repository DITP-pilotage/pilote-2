import { type DateTrunc } from '@pilote/kpilote-shared/dates'
import { type FonctionAgregation } from '@pilote/kpilote-shared/indicateur'
import { groupBy, mapValues } from 'es-toolkit'

import { buildCube, type Cube, findCombinaison } from '@/axe/cube'
import { type AxesIndicateur } from '@/axe/loadAxesIndicateur'
import { type AxeCalcul, type ModaliteCalcul, type Selection } from '@/axe/modalites'
import { type Bucket } from '@/framework/bucket'
import { getFonctionAgregationActive } from '@/indicateur/resolveAgregation'
import { type IndividuRef, type PointInterne } from '@/valeurAvancement/resolveSerieNoeud'
import { type SerieWindow } from '@/valeurAvancement/serieWindow'

// Ce qui se charge une fois (hiérarchie, axes), et ce qui s'accumule au fil des lots.
export type Resolution = {
  indicateurId: string
  dateTrunc: DateTrunc
  window: SerieWindow
  cibleIds: ReadonlySet<string>
  hierarchy: {
    enfantsByParent: ReadonlyMap<string, ReadonlyArray<IndividuRef>>
    fonctionAgregationByReferentiel: ReadonlyMap<string, FonctionAgregation>
    referentielByIndividu: ReadonlyMap<string, string>
  }
  // Dans l'ordre de déclaration ; vide pour un indicateur sans axe.
  axes: ReadonlyArray<AxeCalcul>
  modalites: ReadonlyArray<ModaliteCalcul>
  cube: Cube
  // La combinaison vide seule pour un indicateur sans axe, null pour toutes.
  combinaisonIds: ReadonlyArray<string> | null
  // combinaisonId → (axeId → modaliteId), complété à chaque lot chargé.
  modalitesByCombinaison: Map<string, Map<string, string>>
  // Les sélections demandées, par clé de combinaison.
  selectionsByKey: Readonly<Record<string, ReadonlyArray<Selection>>>
  // combinaisonId → sélections demandées que ses saisies alimentent.
  fedSelectionsByCombinaison: Map<string, ReadonlyArray<Selection>>
  // Une seule instance par date distincte : un `PlainDate` pèse plus que la
  // valeur qu'il date, et un historique n'a que quelques dizaines de dates.
  dateByIso: Map<string, Bucket>
  // Séries résolues : celles des cibles, et celles des individus agrégés tant que leur
  // parent ne les a pas lues. Réduites aux points demandés (`window`).
  seriesByIndividu: Map<string, SeriesBySelection>
}

// Les séries d'un individu, par sélection demandée (l'objet lui-même sert de clé). Une
// sélection sans valeur n'y est pas.
export type SeriesBySelection = ReadonlyMap<Selection, ReadonlyArray<PointInterne>>

// Ce qu'une résolution lit avant tout calcul : le sous-arbre des cibles, les fonctions
// d'agrégation et les axes de l'indicateur. Une lecture groupée les charge pour tous
// ses indicateurs à la fois (`loadLastPointsByIndicateur`).
export type ResolutionMetadata = {
  enfantsByParent: ReadonlyMap<string, ReadonlyArray<IndividuRef>>
  allNodes: ReadonlyMap<string, IndividuRef>
  fonctionAgregationByReferentiel: ReadonlyMap<string, FonctionAgregation>
  axes: AxesIndicateur
  // Lue seulement pour un indicateur sans axe : ses saisies portent toutes sur elle.
  emptyCombinaisonId: string | null
}

export const buildResolution = ({
  indicateurId,
  individusCibles,
  dateTrunc,
  selections,
  window,
  metadata,
}: {
  indicateurId: string
  individusCibles: ReadonlyArray<IndividuRef>
  dateTrunc: DateTrunc
  selections: ReadonlyArray<Selection>
  window: SerieWindow
  metadata: ResolutionMetadata
}): Resolution => {
  const { declarations, modalites } = metadata.axes
  const axesCalcul = declarations.map((declaration) => ({
    id: declaration.axeId,
    fonction: declaration.fonction,
  }))
  const cube = buildCube({ axes: axesCalcul, modalites })
  return {
    indicateurId,
    dateTrunc,
    window,
    cibleIds: new Set(individusCibles.map((cible) => cible.id)),
    hierarchy: {
      enfantsByParent: metadata.enfantsByParent,
      fonctionAgregationByReferentiel: metadata.fonctionAgregationByReferentiel,
      referentielByIndividu: new Map(
        [...metadata.allNodes.values()].map((individu) => [individu.id, individu.referentielId]),
      ),
    },
    axes: axesCalcul,
    modalites,
    cube,
    combinaisonIds: metadata.emptyCombinaisonId === null ? null : [metadata.emptyCombinaisonId],
    modalitesByCombinaison: new Map(),
    selectionsByKey: groupSelectionsByKey({ cube, selections }),
    fedSelectionsByCombinaison: new Map(),
    dateByIso: new Map(),
    seriesByIndividu: new Map(),
  }
}

// Les sélections demandées, par clé de combinaison. Celles qui citent une modalité inconnue
// du cube sont écartées : elles n'ont pas de valeur.
const groupSelectionsByKey = ({
  cube,
  selections,
}: {
  cube: Cube
  selections: ReadonlyArray<Selection>
}): Record<string, Selection[]> => {
  const entries = selections.flatMap((selection) => {
    const combinaison = findCombinaison({ cube, selection })
    return combinaison ? [{ key: combinaison.key, selection }] : []
  })
  return mapValues(
    groupBy(entries, ({ key }) => key),
    (group) => group.map(({ selection }) => selection),
  )
}

// Même décision que la question 1 du graphe (`buildGrapheSerie`) : l'individu se calcule à
// partir de ses enfants.
export const isAgrege = ({
  resolution,
  individu,
}: {
  resolution: Resolution
  individu: IndividuRef
}): boolean =>
  getFonctionAgregationActive({
    individuId: individu.id,
    hierarchy: resolution.hierarchy,
  }) !== null

// La série d'un individu sur une sélection demandée ; vide sans valeur.
export const getSerie = ({
  seriesByIndividu,
  individu,
  selection,
}: {
  seriesByIndividu: ReadonlyMap<string, SeriesBySelection>
  individu: IndividuRef
  selection: Selection
}): ReadonlyArray<PointInterne> => seriesByIndividu.get(individu.id)?.get(selection) ?? []
