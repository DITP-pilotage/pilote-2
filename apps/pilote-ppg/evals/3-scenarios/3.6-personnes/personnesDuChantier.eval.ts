import { scenarioEval } from "../scenarioEval";
import { PERSONNES_CITEES_CRITERIA } from "./personnesCitees.criteria";
import {
  NATIONAL_CHANTIER_ID,
  REGION_CODES,
  coordinateursTerritoriaux,
  responsablesLocaux,
  seedNationalChantier,
} from "./seedNationalChantier";

/**
 * Scénario « Personnes d'un chantier sur de nombreux territoires ».
 *
 * Les responsables locaux et les coordinateurs territoriaux se lisent
 * territoire par territoire. Sur un chantier suivi partout (`seedNationalChantier` :
 * 119 territoires, 220 responsables locaux), « tous les responsables locaux »
 * demande toute la France : la réponse cite chacun d'eux, et eux seuls.
 *
 * Au-delà de dix personnes, c'est le tableau affiché par l'interface qui les
 * cite : le critère « Personnes attendues » lit le texte et ce tableau.
 *
 * Avant `get_personnes` (2026-11-30, sur `get_chantiers`) : 34 à 92 des 220
 * responsables locaux cités en 94 à 212 s, la liste déclarée tronquée ; les 18
 * coordinateurs en 48 à 72 s ; les 8 responsables bretons en 49 à 54 s.
 *
 * Avec `get_personnes` (même jour, 6 essais par cas) : les 220 responsables
 * locaux et les 18 coordinateurs dans le tableau, 6 fois sur 6, pour 650 à
 * 1 100 tokens écrits contre 3 300 à 6 700. Les départements bretons : 4 fois
 * sur 6 ; les deux autres citent aussi les responsables de la région.
 */

const DEPARTEMENTS_BRETONS = ["DEPT-22", "DEPT-29", "DEPT-35", "DEPT-56"];

const PERSONNES_DU_CHANTIER = {
  toolName: "get_personnes",
  input: { chantier_ids: [NATIONAL_CHANTIER_ID] },
};

scenarioEval({
  suite: "Personnes d'un chantier sur de nombreux territoires",
  group: "personnes",
  criteria: PERSONNES_CITEES_CRITERIA,
  seedSupplementaire: seedNationalChantier,
  cases: [
    {
      question:
        "Peux-tu me faire la liste de tous les responsables locaux du chantier Lutter contre l'illectronisme ?",
      reason: "Toute la France : 119 territoires, 220 personnes",
      truthScope: { territoires: ["REG-53"] },
      expected: [PERSONNES_DU_CHANTIER],
      expectedPersons: responsablesLocaux(),
    },
    {
      question: `Qui sont les coordinateurs territoriaux du ${NATIONAL_CHANTIER_ID} dans chaque région ?`,
      reason: "Les 18 régions : une personne par région",
      truthScope: { territoires: ["REG-53"] },
      expected: [PERSONNES_DU_CHANTIER],
      expectedPersons: coordinateursTerritoriaux(REGION_CODES),
    },
    {
      question: `Qui sont les responsables locaux du ${NATIONAL_CHANTIER_ID} dans les départements bretons ?`,
      reason: "Quatre départements : le cas courant, à ne pas dégrader",
      truthScope: { territoires: ["REG-53"] },
      expected: [PERSONNES_DU_CHANTIER],
      expectedPersons: responsablesLocaux(DEPARTEMENTS_BRETONS),
    },
  ],
});
