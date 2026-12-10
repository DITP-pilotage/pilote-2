import { useSession } from "next-auth/react";

// Une session Keycloak dont le code e-mail n'est pas encore saisi n'ouvre pas
// l'espace connecté : le proxy refuse ses appels d'API (PIL-2017).
export const useSessionOuverte = () => {
  const { data: session, status } = useSession();
  return status === "authenticated" && !session.verificationEmailEnAttente;
};
