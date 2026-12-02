import pLimit from "p-limit";

/**
 * `Promise.all` sur `fns`, avec au plus `concurrency` appels en cours à la
 * fois. Les résultats gardent l'ordre de `fns`.
 *
 * `Promise.all` seul lance tout d'un coup : sur une grande liste, les lectures
 * saturent le pool de connexions de la base, et celles qui attendent une
 * connexion échouent.
 */
export const withConcurrency = <TResult>(
  fns: (() => Promise<TResult>)[],
  concurrency: number,
): Promise<TResult[]> => {
  const limit = pLimit(concurrency);
  return Promise.all(fns.map((fn) => limit(fn)));
};
