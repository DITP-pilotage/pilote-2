/**
 * Les territoires sur lesquels porte un appel d'outil. Le LLM désigne un
 * ensemble (« toutes les régions », « la Bretagne et ses départements ») au
 * lieu d'énumérer ses territoires : il n'a pas à boucler, ni de risque d'en
 * oublier (PIL-1900). Les champs sont en snake_case : c'est le contrat que le
 * LLM remplit.
 *
 * `HABILITATION_REGION`, `HABILITATION_DEPARTEMENT` et
 * `HABILITATION_TERRITOIRE` désignent les régions, les départements et les
 * territoires auxquels l'utilisateur est habilité, pas tous ceux de France :
 * le nom dit ce que l'outil lit vraiment.
 */
export type Perimetre =
  | { type: "SELECTION"; territoire_codes: string[] }
  | { type: "REGION_ET_SES_DEPARTEMENTS"; region_code: string }
  | { type: "FRANCE_ET_SES_REGIONS" }
  | { type: "HABILITATION_REGION" }
  | { type: "HABILITATION_DEPARTEMENT" }
  | { type: "HABILITATION_TERRITOIRE" };
