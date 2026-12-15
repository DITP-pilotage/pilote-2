import type { LlmProbe } from "./LlmProbe";

export interface LlmProbeRepository {
  save(probe: LlmProbe): Promise<void>;

  findLatest(): Promise<LlmProbe | null>;

  /**
   * La dernière mesure à l'état normal. Pendant une perturbation, c'est la
   * première mesure anormale : il en faut deux de suite pour changer d'état,
   * la première est donc encore enregistrée à l'état normal.
   */
  findLatestNormal(): Promise<LlmProbe | null>;
}
