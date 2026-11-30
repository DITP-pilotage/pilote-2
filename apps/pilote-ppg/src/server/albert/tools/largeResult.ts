/**
 * La taille au-delà de laquelle un résultat d'outil n'est plus rendu en
 * entier au modèle, en caractères de JSON : 2 000 tokens environ (PIL-2082).
 *
 * Un résultat est relu à chaque étape du tour puis à chaque tour qui suit, à
 * 80 ms environ par millier de tokens. Les plus gros relevés pesaient 6 800
 * tokens (un encart de synthèse), 14 300 (une liste de chantiers) et 24 000
 * (les commentaires d'un chantier). En deçà du seuil, rien n'est abrégé : le
 * modèle répond aux questions de suivi sans rappeler d'outil.
 */
export const LARGE_RESULT_CHARS = 8000;

export const isLargeResult = ({ serialized }: { serialized: string }) =>
  serialized.length > LARGE_RESULT_CHARS;

/** En deçà, la mention qui remplace un texte est aussi longue que lui. */
const LONG_TEXT_CHARS = 200;

/**
 * Un texte long d'un résultat volumineux, remplacé là où il se lisait par la
 * façon de le relire : dite ailleurs dans le résultat, la consigne n'était
 * pas suivie.
 */
export const abridgedText = ({
  text,
  recall,
}: {
  text: string;
  recall: string;
}) =>
  text.length > LONG_TEXT_CHARS
    ? `[Texte abrégé : pour le lire en entier, ${recall}.]`
    : text;
