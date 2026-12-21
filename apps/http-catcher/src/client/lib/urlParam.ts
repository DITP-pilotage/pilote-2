/** Valeur d'un paramètre de l'URL de la page, `null` s'il est absent. */
export const readUrlParam = (name: string): string | null =>
  new URLSearchParams(window.location.search).get(name)

/** Écrit ou retire un paramètre de l'URL sans recharger la page ni ajouter d'entrée d'historique. */
export const writeUrlParam = ({
  name,
  value,
}: {
  name: string
  value: string | undefined
}): void => {
  const url = new URL(window.location.href)
  if (value === undefined) url.searchParams.delete(name)
  else url.searchParams.set(name, value)
  window.history.replaceState(null, '', url)
}
