import { listCombinaisonsFedBy } from '@/axe/cube'
import { type Selection } from '@/axe/modalites'
import { listEnfants } from '@/indicateur/individuHierarchy'
import { type SaisiesCellule } from '@/valeurAvancement/cellule'
import { findCombinaisonSaisie } from '@/valeurAvancement/indexSaisies'
import { isAgrege, type Resolution } from '@/valeurAvancement/resolution'
import { type IndividuRef } from '@/valeurAvancement/resolveSerieNoeud'

// Une série n'a de points que sur une sélection observée : alimentée par au moins une saisie
// de l'individu ou d'un de ses descendants. Les autres ne passent pas par le moteur. Une
// lecture de tout le cube (`loadSeriesBySelection`) en demande des centaines pour chaque
// individu du sous-arbre, la plupart jamais saisies.

// Les sélections demandées que les saisies d'une combinaison alimentent ; aucune si elles ne
// sont pas lues. On énumère ces sélections au lieu de tester chacune de celles qu'on demande.
const listFedSelections = ({
  resolution,
  combinaisonId,
}: {
  resolution: Resolution
  combinaisonId: string
}): ReadonlyArray<Selection> => {
  const known = resolution.fedSelectionsByCombinaison.get(combinaisonId)
  if (known) return known
  const { cube, modalitesByCombinaison, selectionsByKey } = resolution
  const saisie = findCombinaisonSaisie({ cube, modalitesByCombinaison, combinaisonId })
  const combinaisons = saisie ? listCombinaisonsFedBy(saisie) : []
  const selections = combinaisons.flatMap((combinaison) => selectionsByKey[combinaison.key] ?? [])
  resolution.fedSelectionsByCombinaison.set(combinaisonId, selections)
  return selections
}

// Les sélections observées de chaque individu saisi du lot.
export const groupObservedSelections = ({
  resolution,
  cellules,
}: {
  resolution: Resolution
  cellules: ReadonlyArray<SaisiesCellule>
}): Map<string, Set<Selection>> => {
  const observedBySaisi = new Map<string, Set<Selection>>()
  for (const { individuId, combinaisonId, saisies } of cellules) {
    if (saisies.length === 0) continue
    const observed = observedBySaisi.get(individuId) ?? new Set<Selection>()
    for (const selection of listFedSelections({ resolution, combinaisonId })) {
      observed.add(selection)
    }
    observedBySaisi.set(individuId, observed)
  }
  return observedBySaisi
}

// Les sélections observées d'un individu du lot : celles de ses saisies s'il est saisi ;
// s'il est agrégé, celles d'au moins un de ses enfants, saisi dans le lot ou déjà résolu.
export const listObservedSelections = ({
  resolution,
  individu,
  observedBySaisi,
}: {
  resolution: Resolution
  individu: IndividuRef
  observedBySaisi: ReadonlyMap<string, ReadonlySet<Selection>>
}): ReadonlySet<Selection> => {
  if (!isAgrege({ resolution, individu })) return observedBySaisi.get(individu.id) ?? new Set()
  const observed = new Set<Selection>()
  for (const enfant of listEnfants({ hierarchy: resolution.hierarchy, individu })) {
    for (const selection of observedBySaisi.get(enfant.id) ?? []) observed.add(selection)
    const series = resolution.seriesByIndividu.get(enfant.id)
    for (const selection of series?.keys() ?? []) observed.add(selection)
  }
  return observed
}
