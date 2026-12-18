import { groupBy, mapValues, uniq } from 'es-toolkit'

import { normalizeForMatch } from '../texte'
import { type Rapprochement } from '../valeurImport'

// `alias` : d'autres libellés qui désignent le candidat (« Total » pour « Tous »).
export type CandidatRapprochement = { id: string; nom: string; alias?: ReadonlyArray<string> }

type KeyedId = { key: string; id: string }

const groupIdsByKey = (entries: ReadonlyArray<KeyedId>): Record<string, string[]> =>
  mapValues(
    groupBy(
      // Un identifiant fait de ponctuation (`*`) n'a pas de clé : il ne se rapproche que par son nom.
      entries.filter((entry) => entry.key !== ''),
      (entry) => entry.key,
    ),
    (group) => uniq(group.map((entry) => entry.id)),
  )

// Rapproche sans IA les libellés qui désignent sans ambiguïté un candidat, par
// son identifiant public ou par son nom, puis par un de ses alias. Deux
// candidats de même nom laissent le libellé à rapprocher : on ne tranche pas au
// hasard. Un alias ne compte que si aucun nom ne correspond : une modalité
// nommée « Total » l'emporte sur l'alias « Total » de « Tous ».
export const matchLibellesExact = ({
  libelles,
  candidats,
}: {
  libelles: ReadonlyArray<string>
  candidats: ReadonlyArray<CandidatRapprochement>
}): { rapprochements: Record<string, Rapprochement>; restants: string[] } => {
  const idsByKey = groupIdsByKey(
    candidats.flatMap((candidat) =>
      [candidat.id, candidat.nom].map((texte) => ({
        key: normalizeForMatch(texte),
        id: candidat.id,
      })),
    ),
  )
  const idsByAlias = groupIdsByKey(
    candidats.flatMap((candidat) =>
      (candidat.alias ?? []).map((alias) => ({ key: normalizeForMatch(alias), id: candidat.id })),
    ),
  )

  const rapprochements: Record<string, Rapprochement> = {}
  const restants: string[] = []
  for (const libelle of libelles) {
    const key = normalizeForMatch(libelle)
    const ids = idsByKey[key] ?? idsByAlias[key] ?? []
    const [id] = ids
    if (ids.length === 1 && id !== undefined) {
      rapprochements[libelle] = { statut: 'RESOLU', publicId: id, par: 'EXACT' }
    } else {
      restants.push(libelle)
    }
  }
  return { rapprochements, restants }
}
