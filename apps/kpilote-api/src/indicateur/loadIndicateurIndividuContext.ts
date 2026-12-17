import { type FonctionAgregation } from '@pilote/kpilote-shared/indicateur'
import { groupBy, uniq, uniqBy } from 'es-toolkit'

import { withConcurrency } from '@/framework/concurrency'
import { db } from '@/framework/persistence/dbStore'
import { type IndividuRef } from '@/valeurAvancement/resolveSerieNoeud'

export const loadIndividusByPublicId = async (
  publicIds: ReadonlyArray<string>,
): Promise<IndividuRef[]> => {
  const rows = await db().individu.findMany({
    where: { publicId: { in: [...publicIds] } },
    orderBy: { publicId: 'asc' },
  })
  return rows.map(({ id, publicId, referentielId }) => ({ id, publicId, referentielId }))
}

const toIndividuRef = ({ id, publicId, referentielId }: IndividuRef): IndividuRef => ({
  id,
  publicId,
  referentielId,
})

export const loadSousArbre = async (
  cibles: ReadonlyArray<IndividuRef>,
): Promise<{
  allNodes: Map<string, IndividuRef>
  enfantsByParent: Map<string, IndividuRef[]>
}> => {
  const allNodes = new Map<string, IndividuRef>()
  for (const cible of cibles) allNodes.set(cible.id, cible)
  const enfantsByParent = new Map<string, IndividuRef[]>()
  let currentLevel = cibles.map((cible) => cible.id)

  while (currentLevel.length > 0) {
    const relations = await db().relation.findMany({
      where: { parentId: { in: currentLevel } },
      include: { child: true },
    })
    if (relations.length === 0) break

    const nextLevel: string[] = []
    // Un individu déjà vu garde son objet : `allNodes` et `enfantsByParent` le partagent.
    const refOf = (child: IndividuRef): IndividuRef => {
      const known = allNodes.get(child.id)
      if (known) return known
      const ref = toIndividuRef(child)
      allNodes.set(child.id, ref)
      nextLevel.push(child.id)
      return ref
    }
    const enfants = relations.map(({ parentId, child }) => ({ parentId, enfant: refOf(child) }))
    // Un parent n'est interrogé qu'une fois : ses enfants arrivent tous dans ce niveau.
    const enfantsOfLevel = groupBy(enfants, (enfant) => enfant.parentId)
    for (const [parentId, parentEnfants] of Object.entries(enfantsOfLevel)) {
      enfantsByParent.set(
        parentId,
        parentEnfants.map(({ enfant }) => enfant),
      )
    }
    currentLevel = nextLevel
  }

  return { allNodes, enfantsByParent }
}

export const loadFonctionsAgregation = async (
  indicateurId: string,
): Promise<Map<string, FonctionAgregation>> => {
  const indicateurReferentiels = await db().indicateurReferentiel.findMany({
    where: { indicateurId },
  })
  return new Map(
    indicateurReferentiels.map((indicateurReferentiel) => [
      indicateurReferentiel.referentielId,
      indicateurReferentiel.fonctionAgregation,
    ]),
  )
}

// Les fonctions d'agrégation de plusieurs indicateurs, en une requête. Un indicateur
// sans référentiel lié a une Map vide.
const loadFonctionsAgregationByIndicateur = async (
  indicateurIds: ReadonlyArray<string>,
): Promise<ReadonlyMap<string, Map<string, FonctionAgregation>>> => {
  const indicateurReferentiels = await db().indicateurReferentiel.findMany({
    where: { indicateurId: { in: [...indicateurIds] } },
  })
  const byIndicateur = groupBy(
    indicateurReferentiels,
    (indicateurReferentiel) => indicateurReferentiel.indicateurId,
  )
  return new Map(
    indicateurIds.map((indicateurId) => [
      indicateurId,
      new Map(
        (byIndicateur[indicateurId] ?? []).map((indicateurReferentiel) => [
          indicateurReferentiel.referentielId,
          indicateurReferentiel.fonctionAgregation,
        ]),
      ),
    ]),
  )
}

type SousArbre = Awaited<ReturnType<typeof loadSousArbre>>

// Le sous-arbre de chaque individu, une fois par individu distinct : plusieurs
// indicateurs lus sur le même individu partagent sa hiérarchie.
const loadSousArbreByIndividu = async (
  individus: ReadonlyArray<IndividuRef>,
): Promise<ReadonlyMap<string, SousArbre>> => {
  const distincts = uniqBy([...individus], (individu) => individu.id)
  const entries = await withConcurrency(
    distincts.map(
      (individu) => async () => [individu.id, await loadSousArbre([individu])] as const,
    ),
  )
  return new Map(entries)
}

// Un indicateur lu sur un individu, dans une lecture groupée de plusieurs indicateurs.
export type IndicateurReading = { indicateurId: string; individu: IndividuRef }

// La hiérarchie d'une lecture groupée : le sous-arbre de chaque individu lu et les
// fonctions d'agrégation de chaque indicateur. Les lectures groupées d'un même appel
// (derniers points, objectifs) la chargent une fois et la partagent.
export type ReadingsHierarchy = {
  sousArbreByIndividu: ReadonlyMap<string, SousArbre>
  fonctionsByIndicateur: ReadonlyMap<string, Map<string, FonctionAgregation>>
}

export const loadReadingsHierarchy = async (
  readings: ReadonlyArray<IndicateurReading>,
): Promise<ReadingsHierarchy> => {
  const [sousArbreByIndividu, fonctionsByIndicateur] = await Promise.all([
    loadSousArbreByIndividu(readings.map((reading) => reading.individu)),
    loadFonctionsAgregationByIndicateur(uniq(readings.map((reading) => reading.indicateurId))),
  ])
  return { sousArbreByIndividu, fonctionsByIndicateur }
}

// Le sous-arbre d'un individu lu ; l'individu seul s'il n'a pas été chargé.
export const sousArbreOf = ({
  hierarchy,
  individu,
}: {
  hierarchy: ReadingsHierarchy
  individu: IndividuRef
}): SousArbre =>
  hierarchy.sousArbreByIndividu.get(individu.id) ?? {
    allNodes: new Map([[individu.id, individu]]),
    enfantsByParent: new Map(),
  }

// Une lecture groupée rend un résultat par indicateur : un indicateur lu deux fois
// perdrait une de ses lectures sans le dire.
export const assertOneReadingPerIndicateur = (readings: ReadonlyArray<IndicateurReading>) => {
  const indicateurIds = readings.map((reading) => reading.indicateurId)
  if (uniq(indicateurIds).length === indicateurIds.length) return
  throw new Error('Une lecture groupée lit chaque indicateur une seule fois.')
}
