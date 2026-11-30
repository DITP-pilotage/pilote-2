import type { $Enums } from "@prisma/client";
import { comparer } from "@/server/albert/tools/indicateursACompleter";
import { libelleMaille } from "@/server/albert/tools/libelles";
import type { NombresParMaille } from "@/server/albert/tools/resumeIndicateursACompleter";
import type { LignePvaEnCours } from "@/server/chantiers/infrastructure/queries/GetPvaEnCoursQuery";

export type IndicateurPvaResume = { indicateur: string } & NombresParMaille;
export type ChantierPvaResume = {
  chantier: string;
  nombre_pva: number;
  indicateurs: IndicateurPvaResume[];
};
export type ResumePvaEnCours = {
  perimetre: string;
  nombre_pva: number;
  dont_reception_accusee: number;
  chantiers: ChantierPvaResume[];
  sans_pva_en_cours?: string[];
};

/** Des nombres de PVA, pas de territoires : un flux par date de valeur. */
const nombresParMaille = (
  lignes: LignePvaEnCours[],
  mailles: $Enums.Maille[],
): NombresParMaille =>
  Object.fromEntries(
    mailles.map((maille) => [
      libelleMaille({ maille }),
      lignes.filter((ligne) => ligne.maille === maille).length,
    ]),
  );

/**
 * Ce que le modèle lit des PVA en cours : les totaux, calculés ici pour qu'il
 * n'additionne rien, et les indicateurs par chantier. Ni territoire nommé, ni
 * date, ni motif, ni auteur : tout cela reste dans le tableau.
 */
export function resumerPvaEnCours({
  lignes,
  mailles,
  perimetre,
  unSeulTerritoire,
  demandesExplicites,
}: {
  lignes: LignePvaEnCours[];
  mailles: $Enums.Maille[];
  perimetre: string;
  unSeulTerritoire: boolean;
  demandesExplicites: string[];
}): ResumePvaEnCours {
  const chantiers: ChantierPvaResume[] = [
    ...Map.groupBy(lignes, (ligne) => ligne.chantierId).entries(),
  ]
    .sort(([gauche], [droite]) => comparer(gauche, droite))
    .map(([, lignesChantier]) => {
      const premiereLigne = lignesChantier[0]!;
      const indicateurs = [
        ...Map.groupBy(lignesChantier, (ligne) => ligne.indicateurId).entries(),
      ]
        .sort(([gauche], [droite]) => comparer(gauche, droite))
        .map(([, lignesIndicateur]) => ({
          indicateur: `${lignesIndicateur[0]!.indicateurId} · ${lignesIndicateur[0]!.indicateurNom}`,
          ...(!unSeulTerritoire && nombresParMaille(lignesIndicateur, mailles)),
        }));
      return {
        chantier: `${premiereLigne.chantierId} · ${premiereLigne.chantierNom}`,
        nombre_pva: lignesChantier.length,
        indicateurs,
      };
    });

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
    nombre_pva: lignes.length,
    dont_reception_accusee: lignes.filter(
      (ligne) => ligne.etat === "RECEPTION_ACCUSEE",
    ).length,
    chantiers,
    ...(sansPva.length > 0 && { sans_pva_en_cours: sansPva }),
  };
}
