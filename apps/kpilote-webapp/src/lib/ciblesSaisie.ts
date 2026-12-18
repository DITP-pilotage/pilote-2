import { type FonctionAgregationAxe } from '@pilote/kpilote-shared/axe'
import { type IndividuApiModel } from '@pilote/kpilote-shared/individu'
import { type CiblesSaisie } from '@pilote/kpilote-shared/valeurImport'
import { sortBy, uniqBy } from 'es-toolkit'

import { type AxeWithModalites } from '@/lib/axes/selection'

// Même ensemble que celui que l'API charge pour Albert : les individus des
// référentiels de l'indicateur, et, pour chaque axe, sa fonction et toutes ses
// modalités, triés par identifiant. Les niveaux qui se saisissent se déduisent
// de la fonction (`valeurImport/niveauxAxe.ts`).
export const buildCiblesSaisie = ({
  individus,
  axes,
}: {
  // Tous les individus des référentiels de l'indicateur, doublons possibles.
  individus: ReadonlyArray<IndividuApiModel>
  // Dans l'ordre de déclaration de l'indicateur, avec l'arbre complet des modalités.
  axes: ReadonlyArray<AxeWithModalites & { fonction: FonctionAgregationAxe }>
}): CiblesSaisie => ({
  individus: sortBy(
    uniqBy(individus, (individu) => individu.id),
    [(individu) => individu.id],
  ).map((individu) => ({ id: individu.id, nom: individu.nom, referentiel: individu.referentiel })),
  axes: axes.map((axe) => ({
    id: axe.id,
    nom: axe.nom,
    fonction: axe.fonction,
    modalites: sortBy(axe.modalites, [(modalite) => modalite.id]).map((modalite) => ({
      id: modalite.id,
      nom: modalite.nom,
      parent: modalite.parent,
    })),
  })),
})
