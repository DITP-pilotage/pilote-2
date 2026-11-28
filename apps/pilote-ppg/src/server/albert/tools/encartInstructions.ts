/**
 * Ce que le modèle principal lit quand un encart rédigé est affiché. Sans
 * dépendance serveur : l'outil des suites l'importe aussi.
 */

/**
 * En tête du résultat, avant le texte de l'encart : la seule mention « ne le
 * recopie pas », en fin de résultat, laissait une réponse sur cinq réécrire
 * la synthèse sous l'encart, jusqu'à 2 300 caractères (PIL-2078).
 */
export const ENCART_SHOWN_INSTRUCTION =
  "L'encart ci-dessous est déjà affiché à l'utilisateur. Pour cette demande, ta réponse tient en une seule phrase, qui l'annonce : n'en reprends ni le texte, ni les chiffres, ni les chantiers, même si la demande pose des questions auxquelles il répond.";

/** Les outils qui affichent un encart rédigé. */
export const ENCART_TOOLS = [
  "rediger_synthese_territoire",
  "rediger_comparaison_territoires",
  "rediger_synthese_chantier",
];

/**
 * Rendu avec les suites proposées après un encart : la consigne de l'encart
 * est alors une étape plus haut, et la réponse recommençait à le résumer.
 */
export const ENCART_SHOWN_REMINDER =
  "L'encart est déjà affiché à l'utilisateur : ta réponse tient en une seule phrase, qui l'annonce, sans reprendre son contenu.";
