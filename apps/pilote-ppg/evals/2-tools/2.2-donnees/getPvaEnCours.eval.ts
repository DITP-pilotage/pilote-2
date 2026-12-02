import type { ToolCase } from "../../types";
import { toolSelectionEval } from "../toolSelectionEval";

/**
 * Niveau 2 — `get_propositions_en_cours`.
 *
 * L'agent appelle l'outil, en un seul appel, quand la demande porte sur les
 * propositions de valeur d'avancement (PVA) elles-mêmes : celles à traiter, en
 * attente de décision, par chantier, indicateur ou territoire. Sans chantier,
 * indicateur ni territoire cité, l'appel se fait sans filtre (tous les
 * territoires de l'utilisateur).
 *
 * Il répond aussi aux chantiers qui ont des PVA. Les cas négatifs gardent
 * les frontières avec les outils voisins : les VA non à jour
 * (`get_indicateurs_a_completer`) et le fonctionnement des PVA
 * (`consulter_centre_aide`).
 */

const CASES: ToolCase[] = [
  {
    question:
      "Quelles sont les propositions de valeur d'avancement à traiter ?",
    reason: "prompt de l'accueil : tout le périmètre, sans filtre",
    expected: [
      {
        toolName: "get_propositions_en_cours",
        input: { perimetre: { type: "HABILITATION_TERRITOIRE" } },
      },
    ],
  },
  {
    question:
      "Quelles sont les propositions de valeur d'avancement à traiter ?",
    reason:
      "prompt de l'accueil sur une région : tous les territoires, jamais la seule région courante",
    contexteAccueil: { territoireCode: "REG-53", jalon: 2026 },
    expected: [
      {
        toolName: "get_propositions_en_cours",
        input: { perimetre: { type: "HABILITATION_TERRITOIRE" } },
      },
    ],
  },
  {
    question:
      "Quelles sont les propositions de valeur d'avancement à traiter ?",
    reason:
      "prompt de l'accueil national : l'outil, NAT-FR seul valant tous les territoires dans le code",
    contexteAccueil: { territoireCode: "NAT-FR", jalon: 2026 },
    expected: [{ toolName: "get_propositions_en_cours" }],
  },
  {
    question: "Liste les PVA en cours en Bretagne",
    reason:
      "territoire nommé : recherche, puis cet outil ; le code étend une région seule à ses départements",
    expected: [
      { toolName: "search_territoires" },
      { toolName: "get_propositions_en_cours" },
    ],
  },
  {
    question: "Liste les PVA en cours sur le CH-018",
    reason: "chantier cité : filtre sur ce chantier",
    expected: [
      {
        toolName: "get_propositions_en_cours",
        input: { chantier_ids: ["CH-018"] },
      },
    ],
  },
  {
    question: "Quelles PVA sont en attente sur l'IND-894 ?",
    reason: "indicateur cité : filtre sur cet indicateur",
    expected: [
      {
        toolName: "get_propositions_en_cours",
        input: { indicateur_ids: ["IND-894"] },
      },
    ],
  },
  {
    question:
      "Quelles propositions de valeur d'avancement attendent une décision dans tous les départements ?",
    reason: "un ensemble de territoires : un seul appel avec le périmètre",
    expected: [
      {
        toolName: "get_propositions_en_cours",
        input: { perimetre: { type: "HABILITATION_DEPARTEMENT" } },
      },
    ],
  },
  {
    question:
      "Quelles propositions de valeur ont été faites sur l'IND-1023 dans le Nord ?",
    reason:
      "CAS NÉGATIF : toutes les propositions faites, passées comprises → get_historique_indicateur",
    forbidden: ["get_propositions_en_cours"],
  },
  {
    question: "Quels chantiers ont des PVA en Bretagne ?",
    reason:
      "les chantiers qui ont des PVA : cet outil, pas les chantiers signalés",
    expected: [
      { toolName: "search_territoires" },
      { toolName: "get_propositions_en_cours" },
    ],
    forbidden: ["get_chantiers_signales"],
  },
  {
    question: "Quelles valeurs d'avancement ne sont pas à jour sur le CH-018 ?",
    reason:
      "CAS NÉGATIF : des VA non à jour, pas des propositions → get_indicateurs_a_completer",
    forbidden: ["get_propositions_en_cours"],
  },
  {
    question: "Comment faire une proposition de valeur d'avancement ?",
    reason: "CAS NÉGATIF : une procédure → consulter_centre_aide",
    forbidden: ["get_propositions_en_cours"],
  },
];

toolSelectionEval({
  famille: "donnees",
  tool: "get_propositions_en_cours",
  cases: CASES,
});
