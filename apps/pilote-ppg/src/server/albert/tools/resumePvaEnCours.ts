import type { LignePvaEnCours } from "@/server/chantiers/infrastructure/queries/GetPvaEnCoursQuery";

export type ResumePvaEnCours = {
  perimetre: string;
  nombre_propositions: number;
  sans_proposition_en_cours?: string[];
};

/**
 * Ce que le modèle lit des PVA en cours : le total, calculé ici pour qu'il
 * n'additionne rien. Le détail par chantier, indicateur et territoire est
 * dans le tableau affiché sous sa réponse.
 */
export function resumerPvaEnCours({
  lignes,
  perimetre,
  demandesExplicites,
}: {
  lignes: LignePvaEnCours[];
  perimetre: string;
  demandesExplicites: string[];
}): ResumePvaEnCours {
  const sansPva = demandesExplicites.filter(
    (identifiant) =>
      !lignes.some(
        (ligne) =>
          ligne.chantierId === identifiant ||
          ligne.indicateurId === identifiant,
      ),
  );

  return {
    perimetre,
    nombre_propositions: lignes.length,
    ...(sansPva.length > 0 && { sans_proposition_en_cours: sansPva }),
  };
}
