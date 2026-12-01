import type { LignePvaEnCours } from "@/server/chantiers/infrastructure/queries/GetPvaEnCoursQuery";

export type IndicateurPvaResume = {
  indicateur: string;
  nombre_propositions: number;
};
export type ChantierPvaResume = {
  chantier: string;
  nombre_propositions: number;
  indicateurs: IndicateurPvaResume[];
};
export type ResumePvaEnCours = {
  perimetre: string;
  nombre_propositions: number;
  chantiers: ChantierPvaResume[];
  sans_proposition_en_cours?: string[];
};

/**
 * Ce que le modèle lit des PVA en cours : les nombres, calculés ici pour qu'il
 * n'additionne rien, par chantier et par indicateur. Le reste est dans le
 * tableau. Les lignes arrivent triées par chantier puis par indicateur.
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
  const chantiers = [
    ...Map.groupBy(lignes, (ligne) => ligne.chantierId).values(),
  ].map((lignesChantier): ChantierPvaResume => ({
    chantier: `${lignesChantier[0]!.chantierId} · ${lignesChantier[0]!.chantierNom}`,
    nombre_propositions: lignesChantier.length,
    indicateurs: [
      ...Map.groupBy(lignesChantier, (ligne) => ligne.indicateurId).values(),
    ].map((lignesIndicateur) => ({
      indicateur: `${lignesIndicateur[0]!.indicateurId} · ${lignesIndicateur[0]!.indicateurNom}`,
      nombre_propositions: lignesIndicateur.length,
    })),
  }));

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
    chantiers,
    ...(sansPva.length > 0 && { sans_proposition_en_cours: sansPva }),
  };
}
