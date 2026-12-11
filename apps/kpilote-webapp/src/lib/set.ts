// Ajoute la valeur à l'ensemble, ou l'en retire si elle y est déjà.
export const toggleIn = <T>({ set, value }: { set: ReadonlySet<T>; value: T }): Set<T> => {
  const next = new Set(set)
  if (next.has(value)) next.delete(value)
  else next.add(value)
  return next
}
