import type { ToolCase } from "../../types";
import { toolSelectionEval } from "../toolSelectionEval";

/**
 * Niveau 2 — `get_personnes`.
 *
 * L'agent appelle l'outil quand la demande porte sur les personnes qui suivent
 * un chantier : directeurs de projet, responsables locaux, coordinateurs
 * territoriaux. Seul le chantier est vérifié dans les arguments : le modèle
 * écrit un rôle unique tantôt en tableau, tantôt en chaîne, et l'outil accepte
 * les deux.
 *
 * Les négatifs portent sur les personnes que d'autres outils portent : l'auteur
 * d'une synthèse ou d'un commentaire, le responsable des données d'un
 * indicateur.
 */

const CASES: ToolCase[] = [
  {
    question: "Qui est le directeur de projet du CH-004 ?",
    reason: "les directeurs de projet d'un chantier",
    expected: [
      { toolName: "get_personnes", input: { chantier_ids: ["CH-004"] } },
    ],
  },
  {
    question: "Qui est le responsable local du CH-005 en Bretagne ?",
    reason: "le responsable local d'un chantier sur un territoire",
    expected: [
      { toolName: "get_personnes", input: { chantier_ids: ["CH-005"] } },
    ],
  },
  {
    question: "Donne-moi la liste de tous les responsables locaux du CH-012",
    reason: "une liste sur tous les territoires d'un chantier, en un appel",
    expected: [
      { toolName: "get_personnes", input: { chantier_ids: ["CH-012"] } },
    ],
  },
  {
    question: "Qui sont les coordinateurs territoriaux de chaque région ?",
    reason: "un rôle porté par le territoire, sans chantier nommé",
    expected: [{ toolName: "get_personnes" }],
  },
  {
    question: "Qui dois-je contacter pour le CH-007 dans le Finistère ?",
    reason: "« contacter » sans rôle nommé : les personnes du chantier",
    expected: [
      { toolName: "get_personnes", input: { chantier_ids: ["CH-007"] } },
    ],
  },
  {
    question: "Qui a rédigé la synthèse des résultats du CH-005 en Bretagne ?",
    reason:
      "CAS NÉGATIF : l'auteur d'une synthèse est porté par celle-ci, que renvoie get_chantier_commentaires",
    expected: [{ toolName: "get_chantier_commentaires" }],
    forbidden: ["get_personnes"],
  },
  {
    question:
      "Qui a écrit le dernier commentaire sur les freins du CH-005 en Bretagne ?",
    reason: "CAS NÉGATIF : l'auteur d'un commentaire est porté par celui-ci",
    expected: [{ toolName: "get_chantier_commentaires" }],
    forbidden: ["get_personnes"],
  },
  {
    question: "Qui est le responsable des données de l'IND-005 en Bretagne ?",
    reason:
      "CAS NÉGATIF : le responsable des données est porté par l'indicateur",
    expected: [{ toolName: "get_indicateurs" }],
    forbidden: ["get_personnes"],
  },
];

toolSelectionEval({
  famille: "donnees",
  tool: "get_personnes",
  cases: CASES,
});
