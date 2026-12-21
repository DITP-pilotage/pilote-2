export const MAX_BODY_BYTES = 1_048_576
export const DEFAULT_LIMIT = 200
export const MAX_LIMIT = 500
export const MAX_LIVE_ROWS = 500
export const SOURCE_PATTERN: RegExp = /^[a-z0-9-]+$/
/** Deux envois identiques reçus dans ce délai sont un doublon. */
export const DUPLICATE_WINDOW_MS = 1000
/** Au-delà, les chiffres d'une fenêtre sont calculés sur les requêtes les plus récentes. */
export const MAX_STAT_ROWS = 100_000
export const TOP_ACTIONS_LIMIT = 8
