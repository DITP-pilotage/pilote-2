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
 *
 * « Les responsables » sans autre précision désigne soit tous ceux qui suivent
 * le chantier, soit ses seuls responsables locaux : l'agent appelle l'outil
 * avec le rôle `responsables`, et c'est l'outil qui fait choisir, toujours
 * entre ces deux options. Dès qu'un rôle est nommé, ou que l'utilisateur a
 * choisi, il répond sans demander.
 */

const CASES: ToolCase[] = [
  {
    question: "Qui est le directeur de projet du CH-004 ?",
    reason: "les directeurs de projet d'un chantier",
    expected: [
      { toolName: "get_personnes", input: { chantier_ids: ["CH-004"] } },
    ],
    forbidden: ["clarify_with_choices"],
  },
  {
    question: "Qui est le responsable local du CH-005 en Bretagne ?",
    reason: "le responsable local d'un chantier sur un territoire",
    expected: [
      { toolName: "get_personnes", input: { chantier_ids: ["CH-005"] } },
    ],
    forbidden: ["clarify_with_choices"],
  },
  {
    question: "Donne-moi la liste de tous les responsables locaux du CH-012",
    reason: "une liste sur tous les territoires d'un chantier, en un appel",
    expected: [
      { toolName: "get_personnes", input: { chantier_ids: ["CH-012"] } },
    ],
    forbidden: ["clarify_with_choices"],
  },
  {
    question: "Qui sont les coordinateurs territoriaux de chaque région ?",
    reason: "un rôle porté par le territoire, sans chantier nommé",
    expected: [{ toolName: "get_personnes" }],
    forbidden: ["clarify_with_choices"],
  },
  {
    question: "Qui dois-je contacter pour le CH-007 dans le Finistère ?",
    reason: "« contacter » sans rôle nommé : les personnes du chantier",
    expected: [
      { toolName: "get_personnes", input: { chantier_ids: ["CH-007"] } },
    ],
    forbidden: ["clarify_with_choices"],
  },
  {
    question: "Qui sont les responsables du CH-012 ?",
    reason: "« responsables » seul : l'outil fait choisir, pas l'agent",
    expected: [
      {
        toolName: "get_personnes",
        input: { roles: ["responsables"], chantier_ids: ["CH-012"] },
      },
    ],
    forbidden: ["clarify_with_choices"],
  },
  {
    question: "Donne-moi la liste des responsables du CH-007 en Bretagne",
    reason:
      "« responsables » seul, avec un territoire : le choix reste à faire",
    expected: [
      {
        toolName: "get_personnes",
        input: { roles: ["responsables"], chantier_ids: ["CH-007"] },
      },
    ],
    forbidden: ["clarify_with_choices"],
  },
  {
    question:
      "Tous les responsables du CH-012 : directeurs de projet, responsables locaux et coordinateurs territoriaux",
    reason:
      "le choix « tous les rôles » est fait : les trois rôles, sans question",
    expected: [
      {
        toolName: "get_personnes",
        input: {
          roles: [
            "directeurs_projet",
            "responsables_locaux",
            "coordinateurs_territoriaux",
          ],
          chantier_ids: ["CH-012"],
        },
      },
    ],
    forbidden: ["clarify_with_choices"],
  },
  {
    question: "Les responsables locaux du CH-012",
    reason:
      "le choix « responsables locaux » est fait : ce rôle, sans question",
    expected: [
      {
        toolName: "get_personnes",
        input: { roles: ["responsables_locaux"], chantier_ids: ["CH-012"] },
      },
    ],
    forbidden: ["clarify_with_choices"],
  },
  {
    question: "Les responsables locaux du CH-007 (Bretagne)",
    reason:
      "le même choix, avec le territoire que l'outil reprend entre parenthèses",
    expected: [
      {
        toolName: "get_personnes",
        input: { roles: ["responsables_locaux"], chantier_ids: ["CH-007"] },
      },
    ],
    forbidden: ["clarify_with_choices"],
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
    forbidden: ["get_personnes", "clarify_with_choices"],
  },
];

toolSelectionEval({
  famille: "donnees",
  tool: "get_personnes",
  cases: CASES,
});
