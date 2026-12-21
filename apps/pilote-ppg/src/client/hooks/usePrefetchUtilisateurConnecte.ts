import { api } from "@/server/framework/trpc/api";
import { useBootstrap } from "@/components/_commons/Bootstrap/BootstrapContext";
import { useSessionOuverte } from "@/client/hooks/useSessionOuverte";

const PROFIL_STALE_TIME_MS = 60_000;

export function usePrefetchUtilisateurConnecte() {
  const sessionOuverte = useSessionOuverte();
  const { utilisateurConnecte } = useBootstrap();
  api.profilUtilisateur.getUtilisateurConnecte.useQuery(undefined, {
    enabled: sessionOuverte,
    initialData: utilisateurConnecte,
    staleTime: PROFIL_STALE_TIME_MS,
  });
}
