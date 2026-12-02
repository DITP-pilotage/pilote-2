/**
 * La taille au-delà de laquelle les textes des commentaires ne sont plus
 * rendus au modèle, en caractères de JSON : 25 000 tokens environ.
 *
 * Mesuré le 2026-12-01 sur 129 chantiers : « la France et ses régions » pèse
 * 24 000 caractères en médiane et 95 000 au plus, les 101 départements
 * 123 000 en médiane et 555 000 au plus. Le seuil laisse entier tout ce que
 * l'outil rendait déjà sur une région, une région et ses départements ou la
 * France et ses régions.
 */
export const MAX_COMMENTAIRES_DETAIL_CHARS = 100_000;

/** Ce que l'utilisateur lit à la place des commentaires d'un périmètre trop volumineux (PIL-2104). */
export const COMMENTAIRES_TOO_LARGE_MESSAGE = `**Le volume de commentaires dépasse la limite d'analyse en une seule requête.**

Merci de préciser le périmètre souhaité :

- une région ;
- une région et ses départements ;
- l'ensemble des régions ;
- un ensemble de départements ;
- un type de commentaire.`;

export const COMMENTAIRES_TOO_LARGE_INSTRUCTION =
  "Les commentaires de ce périmètre sont trop volumineux pour être lus d'un coup : tu n'en reçois aucun texte. Pour ces commentaires, écris le texte de `message` tel quel, sans rien y ajouter ni en retirer. Ne résume et n'invente aucun contenu de commentaire.";
