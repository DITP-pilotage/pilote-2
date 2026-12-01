/**
 * `Promise.all` sur `items`, avec au plus `limit` appels en cours à la fois.
 * Les résultats gardent l'ordre de `items`. À la première erreur, plus aucun
 * appel n'est lancé.
 */
export async function mapWithConcurrency<TItem, TResult>({
  items,
  limit,
  run,
}: {
  items: readonly TItem[];
  limit: number;
  run: (item: TItem, index: number) => Promise<TResult>;
}): Promise<TResult[]> {
  const results: TResult[] = Array.from({ length: items.length });
  let next = 0;
  let failed = false;

  const worker = async () => {
    while (!failed && next < items.length) {
      const index = next;
      next += 1;
      try {
        results[index] = await run(items[index], index);
      } catch (error) {
        failed = true;
        throw error;
      }
    }
  };

  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, worker),
  );
  return results;
}
