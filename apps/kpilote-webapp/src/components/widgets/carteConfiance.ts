import { type IndividuApiModel } from '@pilote/kpilote-shared/individu'
import {
  type DernierNiveauConfianceIndividuApiModel,
  type IndiceConfiance,
} from '@pilote/kpilote-shared/niveauConfiance'
import { countBy, keyBy } from 'es-toolkit'

import {
  NIVEAUX_CONFIANCE,
  niveauConfianceFromIndice,
} from '@/components/commentaires/niveauConfianceAffichage'
import { type CarteClasse } from '@/components/widgets/carteClasses'

export const NON_RENSEIGNE = 'NON_RENSEIGNE'
export type CategorieConfiance = IndiceConfiance | typeof NON_RENSEIGNE

// Du plus dégradé au plus serein, puis les individus sans niveau : l'ordre de la
// légende et des compteurs.
export const CATEGORIES_CONFIANCE: ReadonlyArray<CategorieConfiance> = [
  ...NIVEAUX_CONFIANCE.map((niveau) => niveau.indice),
  NON_RENSEIGNE,
]

// ECharts attend des couleurs, pas des classes Tailwind : teintes de la maquette.
const COULEUR_CARTE_PAR_CATEGORIE: Record<CategorieConfiance, string> = {
  OBJECTIF_COMPROMIS: '#da663b',
  APPUIS_NECESSAIRE: '#f0a14c',
  OBJECTIF_ATTEIGNABLE: '#a6da8b',
  OBJECTIF_SECURISE: '#d3efdc',
  NON_RENSEIGNE: '#ebebeb',
}

export const labelOfCategorie = (categorie: CategorieConfiance): string => {
  if (categorie === NON_RENSEIGNE) return 'Non renseigné'
  return niveauConfianceFromIndice(categorie).label
}

export type IndividuCategorie = {
  individu: IndividuApiModel
  categorie: CategorieConfiance
}

// Tous les individus du référentiel : un individu sans niveau reste présent,
// en « Non renseigné ».
export const buildIndividusCategories = ({
  individus,
  niveaux,
}: {
  individus: ReadonlyArray<IndividuApiModel>
  niveaux: ReadonlyArray<DernierNiveauConfianceIndividuApiModel>
}): ReadonlyArray<IndividuCategorie> => {
  const niveauByIndividu = keyBy(niveaux, (niveau) => niveau.individu)
  return individus.map((individu) => ({
    individu,
    categorie: niveauByIndividu[individu.id]?.indice ?? NON_RENSEIGNE,
  }))
}

// La carte colore par valeur numérique : chaque catégorie y prend son rang.
export const valeurOfCategorie = (categorie: CategorieConfiance): number =>
  CATEGORIES_CONFIANCE.indexOf(categorie)

export const formatValeurConfiance = (valeur: number): string => {
  const categorie = CATEGORIES_CONFIANCE[valeur]
  return categorie ? labelOfCategorie(categorie) : '-'
}

export const CARTE_CONFIANCE_CLASSES: ReadonlyArray<CarteClasse> = CATEGORIES_CONFIANCE.map(
  (categorie) => ({
    value: valeurOfCategorie(categorie),
    label: labelOfCategorie(categorie),
    color: COULEUR_CARTE_PAR_CATEGORIE[categorie],
  }),
)

export type CompteurConfiance = { categorie: CategorieConfiance; count: number }

// Une entrée par catégorie, même à zéro : la légende garde toujours la même forme.
export const buildCompteursConfiance = (
  individusCategories: ReadonlyArray<IndividuCategorie>,
): ReadonlyArray<CompteurConfiance> => {
  const countByCategorie = countBy(individusCategories, ({ categorie }) => categorie)
  return CATEGORIES_CONFIANCE.map((categorie) => ({
    categorie,
    count: countByCategorie[categorie] ?? 0,
  }))
}

export const CONFIANCE_TRIS = ['niveau', 'nom'] as const
export type ConfianceTri = (typeof CONFIANCE_TRIS)[number]

const compareNom = (a: IndividuCategorie, b: IndividuCategorie): number =>
  a.individu.nom.localeCompare(b.individu.nom, 'fr')

// Par niveau : du plus dégradé au non renseigné, puis par nom. Le nom se compare
// en français : « Île-de-France » se range parmi les I.
const COMPARATOR_BY_CONFIANCE_TRI: Record<
  ConfianceTri,
  (a: IndividuCategorie, b: IndividuCategorie) => number
> = {
  niveau: (a, b) =>
    valeurOfCategorie(a.categorie) - valeurOfCategorie(b.categorie) || compareNom(a, b),
  nom: compareNom,
}

export const sortIndividusCategories = ({
  individusCategories,
  tri,
}: {
  individusCategories: ReadonlyArray<IndividuCategorie>
  tri: ConfianceTri
}): ReadonlyArray<IndividuCategorie> =>
  individusCategories.toSorted(COMPARATOR_BY_CONFIANCE_TRI[tri])
