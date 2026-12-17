const LOCALHOST = 'localhost'

/** Vrai si l'URL pointe sur le poste lui-même : `localhost` ou un sous-domaine `*.localhost`. */
export const isLocalhostUrl = (url: string): boolean => {
  if (!URL.canParse(url)) return false
  const { hostname } = new URL(url)
  return hostname === LOCALHOST || hostname.endsWith(`.${LOCALHOST}`)
}
