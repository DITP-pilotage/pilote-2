import { describe, expect, test } from "vitest";
import {
  CONSIGNE_REPONSE_PVA,
  pvaEnCoursVersModele,
  versLignePvaDetail,
  type DetailPvaEnCours,
  type GetPvaEnCoursOutput,
} from "@/server/albert/tools/sortiePvaEnCours";
import type { LignePvaEnCours } from "@/server/chantiers/infrastructure/queries/GetPvaEnCoursQuery";

const LIGNE: LignePvaEnCours = {
  chantierId: "CH-012",
  chantierNom: "France Services",
  indicateurId: "IND-245",
  indicateurNom: "Nombre de France Services labellisées",
  unite: "Nombre",
  maille: "DEPT",
  territoireCode: "DEPT-29",
  territoireNomAffiche: "29 - Finistère",
  valeurAvancement: 41,
  dateValeurAvancement: "2025-12-01",
  valeurProposee: 44,
  dateValeurProposee: "2026-03-01",
  dateProposition: "2026-04-02",
  etat: "EN_ATTENTE",
  dateReceptionAccusee: null,
  motif: "Trois structures oubliées",
  sourceDonneeEtMethodeCalcul: "Liste préfectorale",
  auteur: "Marie Dupont",
};

const detailDe = (lignes: LignePvaEnCours[]): DetailPvaEnCours => ({
  perimetre: "tous vos territoires",
  lignes: lignes.map(versLignePvaDetail),
});

const avecLignes = (lignes: LignePvaEnCours[]): GetPvaEnCoursOutput => ({
  resume: {
    perimetre: "tous vos territoires",
    nombre_propositions: lignes.length,
  },
  detail: detailDe(lignes),
});

describe("pvaEnCoursVersModele", () => {
  test("retire le détail et ajoute la consigne de réponse", () => {
    // When
    const { value } = pvaEnCoursVersModele({ output: avecLignes([LIGNE]) });

    // Then
    expect(value).toEqual({
      perimetre: "tous vos territoires",
      nombre_propositions: 1,
      consigne: CONSIGNE_REPONSE_PVA,
    });
  });

  test("ne rend pas au modèle les chantiers d'une sortie enregistrée avant", () => {
    // Given
    // Une conversation enregistrée avant gardait le nombre par chantier dans le résumé.
    const resumeEnregistre = {
      perimetre: "tous vos territoires",
      nombre_propositions: 1,
      chantiers: [
        {
          chantier: "CH-012 · France Services",
          nombre_propositions: 1,
          indicateurs: [],
        },
      ],
    };

    // When
    const { value } = pvaEnCoursVersModele({
      output: {
        resume: resumeEnregistre,
        detail: detailDe([LIGNE]),
      },
    });

    // Then
    expect(value).toEqual({
      perimetre: "tous vos territoires",
      nombre_propositions: 1,
      consigne: CONSIGNE_REPONSE_PVA,
    });
  });

  test("transmet les demandes sans proposition et les champs d'accès avec la consigne", () => {
    // When
    const { value } = pvaEnCoursVersModele({
      output: {
        resume: {
          perimetre: "CH-012, CH-018, tous vos territoires",
          nombre_propositions: 1,
          sans_proposition_en_cours: ["CH-018"],
        },
        detail: detailDe([LIGNE]),
        chantiers_non_accessibles: ["CH-099"],
      },
    });

    // Then
    expect(value).toEqual({
      perimetre: "CH-012, CH-018, tous vos territoires",
      nombre_propositions: 1,
      sans_proposition_en_cours: ["CH-018"],
      chantiers_non_accessibles: ["CH-099"],
      consigne: CONSIGNE_REPONSE_PVA,
    });
  });

  test("ne transmet aucune donnée d'auteur au modèle", () => {
    // When
    const { value } = pvaEnCoursVersModele({ output: avecLignes([LIGNE]) });

    // Then
    const transmis = JSON.stringify(value);
    expect(transmis).not.toContain("Marie Dupont");
    expect(transmis).not.toContain('"auteur"');
  });

  test("renvoie les champs d'accès tels quels sans données", () => {
    // When
    const { value } = pvaEnCoursVersModele({
      output: { acces_refuse: true },
    });

    // Then
    expect(value).toEqual({ acces_refuse: true });
  });

  test("n'ajoute pas de consigne sans proposition", () => {
    // When
    const { value } = pvaEnCoursVersModele({ output: avecLignes([]) });

    // Then
    expect(value).not.toHaveProperty("consigne");
  });
});

describe("versLignePvaDetail", () => {
  test("passe la ligne en snake_case pour l'interface", () => {
    // When
    const detail = versLignePvaDetail(LIGNE);

    // Then
    expect(detail).toEqual({
      chantier_id: "CH-012",
      chantier_nom: "France Services",
      indicateur_id: "IND-245",
      indicateur_nom: "Nombre de France Services labellisées",
      unite: "Nombre",
      maille: "DEPT",
      territoire_code: "DEPT-29",
      territoire_nom_affiche: "29 - Finistère",
      valeur_avancement: 41,
      date_valeur_avancement: "2025-12-01",
      valeur_proposee: 44,
      date_valeur_proposee: "2026-03-01",
      date_proposition: "2026-04-02",
      etat: "EN_ATTENTE",
      date_reception_accusee: null,
      motif: "Trois structures oubliées",
      source_donnee_et_methode_calcul: "Liste préfectorale",
      auteur: "Marie Dupont",
    });
  });
});
