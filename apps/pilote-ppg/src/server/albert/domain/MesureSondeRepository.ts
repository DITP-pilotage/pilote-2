import type { MesureSonde } from "./MesureSonde";

export interface MesureSondeRepository {
  save(mesure: MesureSonde): Promise<void>;

  findLatest(): Promise<MesureSonde | null>;

  /**
   * La dernière mesure à l'état normal. Pendant une perturbation, c'est la
   * première mesure anormale : il en faut deux de suite pour changer d'état,
   * la première est donc encore enregistrée à l'état normal.
   */
  findLatestNormal(): Promise<MesureSonde | null>;
}
