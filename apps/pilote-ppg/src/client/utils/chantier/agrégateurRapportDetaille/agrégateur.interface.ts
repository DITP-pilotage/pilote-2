import { Maille } from "@/shared/maille/Maille.interface";
import { CodeInsee } from "@/shared/territoire/Territoire.interface";

type RépartitionAvancementsMaille = {
  annuel: {
    moyenne: number | null;
  };
};

type RépartitionAvancementsTerritoire = {
  annuel: { avancement: number | null; date: string | null };
};

export type Agrégat = {
  répartition: {
    avancements: RépartitionAvancementsMaille;
  };
  territoires: {
    [clé in CodeInsee]: {
      répartition: {
        avancements: RépartitionAvancementsTerritoire;
      };
      donnéesBrutes: {
        avancements: RépartitionAvancementsTerritoire;
      };
    };
  };
};
export type AgrégatParTerritoire = {
  [key in Maille]: Agrégat;
};
