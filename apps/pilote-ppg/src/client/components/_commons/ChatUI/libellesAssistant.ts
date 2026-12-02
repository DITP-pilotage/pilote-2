export const NOM_ASSISTANT = "Assistant IA PILOTE";

export const libelleActiviteAssistant = (activite: string) =>
  `L'${NOM_ASSISTANT} ${activite}`;

// Numéro arbitraire au lancement : l'équipe l'incrémente à chaque lot de
// corrections publié, pour que les retours aient une référence commune.
export const VERSION_ASSISTANT = "v0.4";
