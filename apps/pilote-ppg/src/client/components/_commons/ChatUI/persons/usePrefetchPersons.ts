import { useEffect, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { api } from "@/server/framework/trpc/api";
import type { PiloteUIMessage } from "@/server/albert/PiloteUIMessage";
import { prefetchPersons } from "@/components/_commons/ChatUI/persons/prefetchPersons";
import { personQueryOptions } from "@/components/_commons/ChatUI/persons/usePerson";

/** Résout les personnes de la réponse en cours dès l'arrivée des résultats d'outils. */
export const usePrefetchPersons = ({
  messages,
  enabled,
}: {
  messages: PiloteUIMessage[];
  enabled: boolean;
}) => {
  const { client } = api.useUtils();
  const queryClient = useQueryClient();
  const readToolCallIds = useRef(new Set<string>());

  useEffect(() => {
    const lastMessage = messages.at(-1);
    if (!enabled || lastMessage?.role !== "assistant") return;

    prefetchPersons({
      parts: lastMessage.parts,
      readToolCallIds: readToolCallIds.current,
      prefetch: (id) =>
        void queryClient.prefetchQuery(
          personQueryOptions({
            id,
            queryClient,
            resolve: (ids) => client.albert.persons.resolve.query({ ids }),
          }),
        ),
    });
  }, [messages, enabled, client, queryClient]);
};
