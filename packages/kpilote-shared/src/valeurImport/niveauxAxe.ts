import { groupBy } from 'es-toolkit'

import { isFonctionCalculAxe } from '../axe'
import { type CiblesSaisie, type Rapprochement } from '../valeurImport'
import { type CandidatRapprochement, matchLibellesExact } from './matchLibellesExact'

// Les niveaux d'un axe sur lesquels un import peut écrire (règle 7 bis de
// `docs/taux-progression.md`). Sur un axe sans calcul (`NONE`), chaque niveau se
// saisit : « Tous », les modalités parentes et les feuilles. Sur un axe calculé
// (`SUM`, `AVG`), seules les feuilles : une valeur saisie plus haut serait gardée
// mais pas lue, l'import la refuse donc.

export type AxeCibles = CiblesSaisie['axes'][number]

// Dans un plan d'import, « Tous » (la marginale de l'axe) se rapproche et se
// corrige comme une modalité : il lui faut un identifiant. `*` ne peut pas être
// l'identifiant public d'une modalité. Il ne part jamais vers l'API : la ligne
// omet l'axe, ce qui désigne sa marginale.
export const MARGINALE_IMPORT = '*'

export const isMarginaleImport = (publicId: string): boolean => publicId === MARGINALE_IMPORT

export const NOM_MARGINALE = 'Tous'

// Les libellés d'un fichier qui désignent « Tous ». Un libellé qui est le nom
// d'une modalité de l'axe désigne cette modalité (`matchLibellesExact`).
const ALIAS_MARGINALE = ['Tous', 'Total', 'Ensemble']

// `profondeur` : 0 pour « Tous » et les modalités du premier niveau, 1 pour leurs
// enfants, etc. Sur un axe calculé, les feuilles sont toutes à 0.
export type CandidatAxe = CandidatRapprochement & { profondeur: number }

// Une colonne de l'axe peut manquer au fichier : ses valeurs portent alors sur « Tous ».
export const isColonneAxeFacultative = (axe: Pick<AxeCibles, 'fonction'>): boolean =>
  !isFonctionCalculAxe(axe.fonction)

const MARGINALE: CandidatAxe = {
  id: MARGINALE_IMPORT,
  nom: NOM_MARGINALE,
  alias: ALIAS_MARGINALE,
  profondeur: 0,
}

// « Tous », puis l'arbre des modalités en profondeur d'abord, frères par identifiant.
const listNiveauxAxe = (axe: Pick<AxeCibles, 'modalites'>): CandidatAxe[] => {
  const enfantsByParent = groupBy(axe.modalites, (modalite) => modalite.parent ?? '')
  const visit = ({ parent, profondeur }: { parent: string; profondeur: number }): CandidatAxe[] =>
    (enfantsByParent[parent] ?? []).flatMap((modalite) => [
      { id: modalite.id, nom: modalite.nom, profondeur },
      ...visit({ parent: modalite.id, profondeur: profondeur + 1 }),
    ])
  return [MARGINALE, ...visit({ parent: '', profondeur: 0 })]
}

const listFeuilles = (axe: Pick<AxeCibles, 'modalites'>): CandidatAxe[] => {
  const parents = new Set(axe.modalites.map((modalite) => modalite.parent))
  return axe.modalites
    .filter((modalite) => !parents.has(modalite.id))
    .map((modalite) => ({ id: modalite.id, nom: modalite.nom, profondeur: 0 }))
}

// Ce qu'une cellule de l'axe peut désigner dans un import, dans l'ordre où on le propose.
export const listCandidatsAxe = (axe: Pick<AxeCibles, 'fonction' | 'modalites'>): CandidatAxe[] =>
  isColonneAxeFacultative(axe) ? listNiveauxAxe(axe) : listFeuilles(axe)

// Rapprochement exact des libellés d'une colonne de l'axe, sur tous ses niveaux.
// Un libellé qui désigne un niveau que l'axe calcule n'est pas laissé inconnu :
// il dit pourquoi on ne peut pas l'importer.
export const matchLibellesAxe = ({
  libelles,
  axe,
}: {
  libelles: ReadonlyArray<string>
  axe: Pick<AxeCibles, 'fonction' | 'modalites'>
}): { rapprochements: Record<string, Rapprochement>; restants: string[] } => {
  const { rapprochements, restants } = matchLibellesExact({
    libelles,
    candidats: listNiveauxAxe(axe),
  })
  const saisissables = new Set(listCandidatsAxe(axe).map((candidat) => candidat.id))
  const toRapprochementSaisissable = (rapprochement: Rapprochement): Rapprochement => {
    if (rapprochement.statut !== 'RESOLU') return rapprochement
    if (saisissables.has(rapprochement.publicId)) return rapprochement
    return { statut: 'NIVEAU_CALCULE', publicId: rapprochement.publicId }
  }
  return {
    rapprochements: Object.fromEntries(
      Object.entries(rapprochements).map(([libelle, rapprochement]) => [
        libelle,
        toRapprochementSaisissable(rapprochement),
      ]),
    ),
    restants,
  }
}
