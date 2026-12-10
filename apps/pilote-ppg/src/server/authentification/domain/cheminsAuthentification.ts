/**
 * Chemins des écrans d'authentification, référencés depuis le proxy, la
 * configuration Auth.js et la mise en page. Les tenir ici plutôt qu'en
 * littéral rend leurs usages traçables par le langage.
 */
export const CHEMIN_CONNEXION = "/connexion";
export const CHEMIN_VERIFICATION_EMAIL = `${CHEMIN_CONNEXION}/verification`;
/** Routes d'API qu'une session en attente de code peut appeler. */
export const PREFIXE_API_VERIFICATION_EMAIL = "/api/verification-connexion";
