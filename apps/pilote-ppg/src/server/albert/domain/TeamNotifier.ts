/** Prévient l'équipe PILOTE ; un message perdu ne fait jamais échouer l'appelant. */
export interface TeamNotifier {
  notify(params: { message: string }): void;
}
