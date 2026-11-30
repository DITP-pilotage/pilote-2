import {
  PROFILS_NATIONAUX_ASSISTANT,
  scenariosTerritoireCoordinateur,
  scenariosTerritoireDITP,
} from "@/components/PageAccueil/scenariosTerritoire";
import type { ChatScenarios } from "@/components/_commons/ChatUI/ChatUI";
import { ProfilEnum } from "@/shared/profil/ProfilEnum";

const idsDesScenarios = (scenarios: ChatScenarios) =>
  scenarios.kind === "grouped"
    ? scenarios.groups.flatMap((groupe) =>
        groupe.scenarios.map((scenario) => scenario.id),
      )
    : [];

describe("scenariosTerritoireDITP", () => {
  test("ne propose plus de rapport : la synthèse se télécharge depuis son encart", () => {
    // When
    const scenarios = scenariosTerritoireDITP({
      territoireCode: "REG-53",
      jalon: 2026,
      estDITPAdmin: true,
      estProfilNational: true,
    });

    // Then
    const ids =
      scenarios.kind === "grouped"
        ? scenarios.groups.flatMap((groupe) =>
            groupe.scenarios.map((scenario) => scenario.id),
          )
        : [];
    expect(ids).toContain("tableau_de_bord_territoire");
    expect(ids).not.toContain("rapport_markdown");
  });
});

describe("suivi des données", () => {
  test("est proposé aux profils nationaux, avec les scénarios DITP", () => {
    // When
    const scenarios = scenariosTerritoireDITP({
      territoireCode: "NAT-FR",
      jalon: 2026,
      estDITPAdmin: false,
      estProfilNational: true,
    });

    // Then
    expect(idsDesScenarios(scenarios)).toEqual(
      expect.arrayContaining(["pva_a_traiter", "indicateurs_a_mettre_a_jour"]),
    );
  });

  test("est proposé aux profils nationaux, avec les scénarios coordinateur", () => {
    // When
    const scenarios = scenariosTerritoireCoordinateur({
      territoireCode: "NAT-FR",
      estProfilNational: true,
    });

    // Then
    expect(idsDesScenarios(scenarios)).toEqual(
      expect.arrayContaining(["pva_a_traiter", "indicateurs_a_mettre_a_jour"]),
    );
  });

  test("n'est pas proposé aux profils territoriaux", () => {
    // When
    const scenarios = scenariosTerritoireCoordinateur({
      territoireCode: "REG-53",
      estProfilNational: false,
    });

    // Then
    expect(idsDesScenarios(scenarios)).not.toContain("pva_a_traiter");
    expect(idsDesScenarios(scenarios)).not.toContain(
      "indicateurs_a_mettre_a_jour",
    );
  });

  test("envoie directement les deux questions", () => {
    // When
    const scenarios = scenariosTerritoireDITP({
      territoireCode: "NAT-FR",
      jalon: 2026,
      estDITPAdmin: false,
      estProfilNational: true,
    });

    // Then
    const groupe =
      scenarios.kind === "grouped"
        ? scenarios.groups.find(({ label }) => label === "Suivi des données")
        : undefined;
    expect(
      groupe?.scenarios.map(({ id, message, mode }) => ({ id, message, mode })),
    ).toEqual([
      {
        id: "pva_a_traiter",
        message:
          "Quelles sont les propositions de valeur d'avancement à traiter ?",
        mode: "send",
      },
      {
        id: "indicateurs_a_mettre_a_jour",
        message: "Quels indicateurs doivent être mis à jour ?",
        mode: "send",
      },
    ]);
  });

  test("vise les profils nationaux et aucun profil territorial", () => {
    // Then
    expect([...PROFILS_NATIONAUX_ASSISTANT].sort()).toEqual(
      [
        ProfilEnum.DITP_ADMIN,
        ProfilEnum.DITP_PILOTAGE,
        ProfilEnum.PR,
        ProfilEnum.PM_ET_CABINET,
        ProfilEnum.CABINET_MTFP,
        ProfilEnum.CABINET_MINISTERIEL,
        ProfilEnum.DIR_ADMIN_CENTRALE,
        ProfilEnum.SECRETARIAT_GENERAL,
        ProfilEnum.DIR_PROJET,
        ProfilEnum.EQUIPE_DIR_PROJET,
      ].sort(),
    );
  });
});
