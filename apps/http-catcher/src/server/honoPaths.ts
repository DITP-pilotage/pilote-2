// Ce que le serveur de dev de Vite garde pour lui : tout, sauf `/in…` et `/api…`.
// Un chemin capté peut finir en `.js` ou `.png` : une liste d'extensions réservées à Vite
// lui ferait avaler des requêtes destinées au catcher.
export const HONO_PATHS_EXCLUDE: RegExp = /^\/(?!in(\/|$)|api(\/|$)).*/
