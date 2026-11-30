import { scenarioEval } from "../scenarioEval";
import { seedIndicateursNombreux } from "./seedValeursACompleter";
import { VALEURS_A_COMPLETER_NOMBREUSES_CRITERIA } from "./valeursACompleterNombreuses.criteria";

/**
 * Scénario « Valeurs à compléter sur un périmètre large » (PIL-2080).
 *
 * La Bretagne compte ici 35 indicateurs à compléter. Les énumérer donne une
 * réponse de plusieurs milliers de caractères, alors que le tableau du détail
 * les affiche déjà : la réponse attendue donne les totaux, renvoie au tableau
 * et propose d'affiner. Sous le seuil (un seul chantier, ou une seule valeur
 * manquante), les indicateurs restent tous présentés.
 *
 * Référence « avant » observée le 2026-11-28, sans borne (6 essais au-delà de
 * 30 indicateurs) : « Résumé borné » 2 sur 6, « Total d'indicateurs exact » et
 * « Renvoi au tableau et affinage » 0 sur 6, des réponses de 198 à 4 401
 * caractères. « Après », avec les totaux à la place du résumé : 6 sur 6 aux
 * trois critères, des réponses de 304 à 528 caractères.
 */

scenarioEval({
  suite: "Valeurs à compléter sur un périmètre large",
  group: "forme",
  criteria: VALEURS_A_COMPLETER_NOMBREUSES_CRITERIA,
  profile: "coordinateur",
  seedSupplementaire: seedIndicateursNombreux,
  cases: [
    {
      history: ["Quels indicateurs dois-je mettre à jour ?"],
      question:
        "Valeurs d'avancement non à jour, valeurs initiales et cibles manquantes",
      reason:
        "Tout le périmètre, les trois types : plus de 30 indicateurs, des totaux et un renvoi au tableau",
      truthScope: { territoires: ["REG-53"] },
    },
    {
      question: "Quelles valeurs initiales manquent en Bretagne ?",
      reason:
        "Un seul type nommé, une région : toujours plus de 30 indicateurs",
      truthScope: { territoires: ["REG-53"] },
    },
    {
      question: "Quelles valeurs cibles manquent sur le CH-018 ?",
      reason:
        "CAS NÉGATIF : un seul indicateur concerné, il reste présenté comme avant",
      truthScope: { territoires: ["REG-53"] },
    },
  ],
});
