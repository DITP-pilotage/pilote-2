// Cible d'un individu telle que la lit le bloc « Cible ». `tauxProgression` vaut null
// quand l'API ne calcule pas de taux alors qu'un objectif existe : cible à 0, cible
// supérieure ou égale à la valeur initiale d'un indicateur à la baisse, ou individu
// sans valeur.
export type Cible = { tauxProgression: number | null; valeurCible: number; dateCible: string }
