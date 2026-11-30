import {
  useQuery,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query";
import { api } from "@/server/framework/trpc/api";
import type { ResolvedPerson } from "@/shared/personne/personReference";
import { personBatcher } from "@/components/_commons/ChatUI/persons/personBatcher";

const DIX_MINUTES_MS = 10 * 60 * 1000;

export const personQueryKey = (id: string) => ["personne", id] as const;

export const personQueryOptions = ({
  id,
  queryClient,
  resolve,
}: {
  id: string;
  queryClient: QueryClient;
  resolve: (ids: string[]) => Promise<ResolvedPerson[]>;
}) => ({
  queryKey: personQueryKey(id),
  queryFn: async (): Promise<ResolvedPerson | null> =>
    (await personBatcher({ queryClient, resolve }).fetch(id)) ?? null,
  staleTime: DIX_MINUTES_MS,
  retry: false,
});

export const usePerson = (id: string) => {
  const { client } = api.useUtils();
  const queryClient = useQueryClient();
  return useQuery(
    personQueryOptions({
      id,
      queryClient,
      resolve: (ids) => client.albert.persons.resolve.query({ ids }),
    }),
  );
};

export const readCachedPerson = (
  queryClient: QueryClient,
  id: string,
): ResolvedPerson | null | undefined =>
  queryClient.getQueryData<ResolvedPerson | null>(personQueryKey(id));
