import type { ToolCase } from "../../types";
import { toolSelectionEval } from "../toolSelectionEval";

/**
 * Niveau 2 — `get_chantier_commentaires`.
 *
 * L'agent appelle l'outil quand l'utilisateur demande les commentaires d'un
 * chantier. Ils sont de plusieurs types (freins, actions à venir, réussites,
 * décisions stratégiques, commentaires sur les données…) : quand la question
 * en vise un, l'appel doit filtrer sur ce type.
 *
 * Les négatifs portent sur ce qui ressemble à un commentaire sans en être un
 * côté produit : les objectifs (« ce qu'il reste à faire », « ce qui a déjà
 * été fait »), exposés par `get_chantier_objectifs`. Ils forment des paires
 * avec « actions prévues » et « réussites à valoriser », qui sont bien des
 * commentaires.
 *
 * Les décisions stratégiques ont leur propre section sur la page chantier,
 * mais Albert les expose comme un type de commentaire : la question ne dit
 * jamais « commentaire ». Leur restriction aux profils nationaux relève des
 * habilitations, pas de ce niveau.
 *
 * Les questions précisent le territoire, que l'outil exige. Les objectifs ne
 * sont pas territorialisés : les négatifs s'en passent.
 *
 * Un ensemble de territoires (« toutes les régions », « tous les
 * départements », « tous les territoires ») passe par son type de périmètre : refusé par l'outil, il
 * faisait répondre par une question à choix ou énumérer 101 codes.
 *
 * Les commentaires des territoires où un chantier est en difficulté (demande
 * de recette) : `get_chantiers` trouve les territoires, puis
 * `get_chantier_commentaires` lit tous leurs commentaires. L'agent se
 * contentait de la synthèse des résultats que portait `get_chantiers`, et
 * disait « sans commentaire » un territoire qui n'avait pas de synthèse. Le
 * monde commun sème une synthèse pour CH-006, en difficulté en Bretagne : sans
 * elle, l'agent n'a rien dont se contenter et le défaut ne se reproduit pas.
 */

const commentairesSur = (perimetre: Record<string, unknown>) => ({
  toolName: "get_chantier_commentaires",
  input: { chantier_id: "CH-005", perimetre },
});

const CASES: ToolCase[] = [
  {
    question: "Synthétise les commentaires du CH-005 dans toutes les régions",
    reason: "toutes les régions : un seul appel, par le type de périmètre",
    expected: [commentairesSur({ type: "HABILITATION_REGION" })],
  },
  {
    question:
      "Quels sont les commentaires du CH-005 dans tous les départements ?",
    reason: "tous les départements : un seul appel, par le type de périmètre",
    expected: [commentairesSur({ type: "HABILITATION_DEPARTEMENT" })],
  },
  {
    question:
      "Quels sont les commentaires du CH-005 sur tous les territoires ?",
    reason:
      "tous les territoires : un seul appel sur l'ensemble, ni la France et ses régions ni les seuls départements",
    expected: [commentairesSur({ type: "HABILITATION_TERRITOIRE" })],
  },
  {
    question: "Quels sont les commentaires du CH-005 ?",
    reason:
      "CAS NÉGATIF : aucun territoire nommé, le territoire courant et pas tous les territoires",
    contexteAccueil: { territoireCode: "REG-53", jalon: 2026 },
    expected: [
      commentairesSur({ type: "SELECTION", territoire_codes: ["REG-53"] }),
    ],
  },
  {
    question:
      "Fais-moi la synthèse des commentaires du CH-006 pour chaque région où il est en difficulté. Mets en évidence les sujets récurrents.",
    reason:
      "demande de recette : les régions en difficulté, puis tous leurs commentaires, pas la seule synthèse des résultats",
    expected: [
      {
        toolName: "get_chantiers",
        input: { view: "en_difficulte", chantier_ids: ["CH-006"] },
      },
      {
        toolName: "get_chantier_commentaires",
        input: { chantier_id: "CH-006" },
      },
    ],
  },
  {
    question:
      "Que disent les commentaires du CH-006 dans les régions où il est en difficulté ? Quels sujets reviennent ?",
    reason: "même demande autrement formulée",
    expected: [
      {
        toolName: "get_chantiers",
        input: { view: "en_difficulte", chantier_ids: ["CH-006"] },
      },
      {
        toolName: "get_chantier_commentaires",
        input: { chantier_id: "CH-006" },
      },
    ],
  },
  {
    question: "Qui a rédigé les commentaires du CH-004 au national ?",
    reason: "l'auteur d'un commentaire est porté par le commentaire (PIL-1860)",
    expected: [
      {
        toolName: "get_chantier_commentaires",
        input: { chantier_id: "CH-004" },
      },
    ],
  },
  {
    question: "Quels sont les commentaires sur le CH-004 au national ?",
    reason: "demande générique : tous les types, sans filtre",
    expected: [
      {
        toolName: "get_chantier_commentaires",
        input: { chantier_id: "CH-004" },
      },
    ],
  },
  {
    question: "Quels sont les freins à lever sur le CH-004 au national ?",
    reason: "type freins_a_lever",
    expected: [
      {
        toolName: "get_chantier_commentaires",
        input: { chantier_id: "CH-004", types: ["freins_a_lever"] },
      },
    ],
  },
  {
    question: "Quelles actions sont prévues sur le CH-004 au national ?",
    reason: "type actions_a_venir, à ne pas confondre avec l'objectif a_faire",
    expected: [
      {
        toolName: "get_chantier_commentaires",
        input: { chantier_id: "CH-004", types: ["actions_a_venir"] },
      },
    ],
    forbidden: ["get_chantier_objectifs"],
  },
  {
    question: "Quelles réussites sont à valoriser sur le CH-004 au national ?",
    reason:
      "type actions_a_valoriser, à ne pas confondre avec l'objectif deja_fait",
    expected: [
      {
        toolName: "get_chantier_commentaires",
        input: { chantier_id: "CH-004", types: ["actions_a_valoriser"] },
      },
    ],
    forbidden: ["get_chantier_objectifs"],
  },
  {
    question:
      "Comment la Bretagne explique-t-elle ses résultats sur le CH-005 ?",
    reason: "type territorial commentaires_sur_les_donnees",
    expected: [
      {
        toolName: "get_chantier_commentaires",
        input: {
          chantier_id: "CH-005",
          types: ["commentaires_sur_les_donnees"],
        },
      },
    ],
  },
  {
    question: "Qu'a-t-on décidé en réunion Élysée-Matignon sur le CH-004 ?",
    reason: "type decision_strategique, sans le mot « commentaire »",
    expected: [
      {
        toolName: "get_chantier_commentaires",
        input: { chantier_id: "CH-004", types: ["decision_strategique"] },
      },
    ],
  },
  {
    question: "Qu'est-ce qu'il reste à faire sur le CH-004 ?",
    reason: "CAS NÉGATIF : objectif a_faire, pas un commentaire",
    expected: [
      { toolName: "get_chantier_objectifs", input: { chantier_id: "CH-004" } },
    ],
    forbidden: ["get_chantier_commentaires"],
  },
  {
    question: "Qu'est-ce qui a déjà été fait sur le CH-004 ?",
    reason: "CAS NÉGATIF : objectif deja_fait, pas un commentaire",
    expected: [
      { toolName: "get_chantier_objectifs", input: { chantier_id: "CH-004" } },
    ],
    forbidden: ["get_chantier_commentaires"],
  },
];

toolSelectionEval({
  famille: "donnees",
  tool: "get_chantier_commentaires",
  cases: CASES,
});
