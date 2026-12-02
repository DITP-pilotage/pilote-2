import { Nouveaute } from "@/server/parametrage-nouveautes/domain/Nouveaute";

export type NouveauteContrat = {
  id: string;
  version: string;
  versionAlbert: string | null;
  date: string;
  contenu: string;
};

export const presenterEnNouveauteContrat = (
  nouveaute: Nouveaute,
): NouveauteContrat => {
  return {
    id: nouveaute.id,
    version: nouveaute.version,
    versionAlbert: nouveaute.versionAlbert,
    date: nouveaute.date,
    contenu: nouveaute.contenu,
  };
};

export const presenterEnListeNouveauteContrat = (
  nouveautes: Nouveaute[],
): NouveauteContrat[] => {
  return nouveautes.map(presenterEnNouveauteContrat);
};
