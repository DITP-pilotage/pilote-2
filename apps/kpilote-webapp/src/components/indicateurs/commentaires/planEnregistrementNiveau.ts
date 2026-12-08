import { type IndiceConfiance } from '@pilote/kpilote-shared/niveauConfiance'

import { type StatutDemande } from '@/components/indicateurs/commentaires/actionsEcriture'

export type NiveauCourant = { niveauConfianceId: string; indice: IndiceConfiance }

export type PlanEnregistrementNiveau = {
  /** Écriture du niveau : à créer, à modifier, ou rien s'il n'a pas changé. */
  niveau:
    | { action: 'creer'; indice: IndiceConfiance }
    | { action: 'modifier'; niveauConfianceId: string; indice: IndiceConfiance }
    | null
  /** Contenu (et statut) du commentaire à écrire après le niveau. */
  mettreAJourCommentaire: boolean
}

// Un niveau se rattache à un commentaire CONFIANCE, et l'API exige un niveau pour
// publier : le brouillon existe d'abord, le niveau s'écrit ensuite, la publication
// vient en dernier. Un brouillon tout juste créé porte déjà son contenu.
export const planEnregistrementNiveau = ({
  commentaireExiste,
  niveauCourant,
  indiceChoisi,
  statut,
}: {
  commentaireExiste: boolean
  niveauCourant: NiveauCourant | undefined
  indiceChoisi: IndiceConfiance | undefined
  statut: StatutDemande
}): PlanEnregistrementNiveau => ({
  niveau: planNiveau({ niveauCourant, indiceChoisi }),
  mettreAJourCommentaire: commentaireExiste || statut === 'PUBLIE',
})

const planNiveau = ({
  niveauCourant,
  indiceChoisi,
}: {
  niveauCourant: NiveauCourant | undefined
  indiceChoisi: IndiceConfiance | undefined
}): PlanEnregistrementNiveau['niveau'] => {
  if (!indiceChoisi) return null
  if (!niveauCourant) return { action: 'creer', indice: indiceChoisi }
  if (niveauCourant.indice === indiceChoisi) return null
  return {
    action: 'modifier',
    niveauConfianceId: niveauCourant.niveauConfianceId,
    indice: indiceChoisi,
  }
}
