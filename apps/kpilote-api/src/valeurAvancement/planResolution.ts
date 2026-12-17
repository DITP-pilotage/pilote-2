import { chunk, partition } from 'es-toolkit'

import { isAgrege, type Resolution } from '@/valeurAvancement/resolution'
import { type IndividuRef } from '@/valeurAvancement/resolveSerieNoeud'

// Des cibles saisies demandées sans leur parent se chargent par lots : la
// conversion des lignes d'un lot est le plus long calcul sans rendre la main.
const CIBLES_PER_STEP = 50

// Un lot du calcul : les saisies d'une fratrie (ou d'un paquet de cibles saisies) à
// charger, et ce que le moteur en tire.
export type ResolutionStep = {
  // Les individus du lot : le graphe y lit leur référentiel.
  individus: ReadonlyArray<IndividuRef>
  // Ceux dont on charge les saisies.
  saisis: ReadonlyArray<IndividuRef>
  // Ceux dont la série est déjà connue.
  resolved: ReadonlyArray<IndividuRef>
  // Ceux dont on garde la série.
  kept: ReadonlyArray<IndividuRef>
  // Ceux dont la série s'oublie après le lot : les enfants agrégés qui ont servi au
  // parent sans être demandés.
  forgotten: ReadonlyArray<IndividuRef>
}

// Les lots d'une résolution, dans l'ordre du calcul. Ils ne dépendent que de la
// hiérarchie et des fonctions d'agrégation, pas des saisies : on les connaît avant
// toute lecture, et une lecture groupée aligne ceux de plusieurs indicateurs.
//
// Le chargement suit le calcul : on ne descend sous un individu que si son
// référentiel agrège, on charge les saisies d'une fratrie (les enfants directs
// d'un même parent) en une requête, on calcule le parent, puis on oublie ce
// qui n'est pas une cible. La mémoire d'une requête est celle d'une fratrie et
// des séries gardées, pas celle de tout le sous-arbre.
export const planResolution = ({
  resolution,
  individusCibles,
}: {
  resolution: Resolution
  individusCibles: ReadonlyArray<IndividuRef>
}): ReadonlyArray<ResolutionStep> => {
  const steps: ResolutionStep[] = []
  // Les individus dont la série sera connue à ce point du calcul.
  const knownIds = new Set<string>()
  const isCible = (individu: IndividuRef): boolean => resolution.cibleIds.has(individu.id)

  // Un individu agrégé : ses enfants agrégés d'abord (en profondeur), puis lui-même à
  // partir de leurs séries et des saisies de ses enfants saisis.
  const planAgrege = (individu: IndividuRef): void => {
    if (knownIds.has(individu.id)) return
    const enfants = resolution.hierarchy.enfantsByParent.get(individu.id) ?? []
    const [agreges, saisis] = partition([...enfants], (enfant) =>
      isAgrege({ resolution, individu: enfant }),
    )
    for (const enfant of agreges) planAgrege(enfant)
    const step: ResolutionStep = {
      individus: [individu, ...enfants],
      saisis,
      resolved: agreges,
      kept: [individu, ...saisis.filter(isCible)],
      forgotten: agreges.filter((enfant) => !isCible(enfant)),
    }
    steps.push(step)
    for (const kept of step.kept) knownIds.add(kept.id)
    for (const forgotten of step.forgotten) knownIds.delete(forgotten.id)
  }

  const [ciblesAgregees, ciblesSaisies] = partition([...individusCibles], (cible) =>
    isAgrege({ resolution, individu: cible }),
  )
  // Les cibles agrégées d'abord : leurs enfants cibles sont résolus au passage.
  for (const cible of ciblesAgregees) planAgrege(cible)
  const remainingCibles = ciblesSaisies.filter((cible) => !knownIds.has(cible.id))
  for (const cibles of chunk(remainingCibles, CIBLES_PER_STEP)) {
    steps.push({ individus: cibles, saisis: cibles, resolved: [], kept: cibles, forgotten: [] })
  }
  return steps
}
