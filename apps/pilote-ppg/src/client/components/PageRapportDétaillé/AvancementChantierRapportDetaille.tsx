export interface AvancementChantierRapportDetaille {
  nationale: {
    statistiques: {
      médiane: number | null;
      maximum: number | null;
      minimum: number | null;
    };
    annuel: {
      moyenne: number | null;
      date: string | null;
    };
  };
  departementale: {
    annuel: {
      moyenne: number | null;
      date: string | null;
    };
  };
  regionale: {
    annuel: {
      moyenne: number | null;
      date: string | null;
    };
  };
}
