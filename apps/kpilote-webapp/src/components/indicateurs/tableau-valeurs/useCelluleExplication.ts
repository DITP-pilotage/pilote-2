import { type ValeurAvancementListApiModel } from '@pilote/kpilote-shared/valeurAvancement'
import {
  type CelluleValeur,
  type ContributionsRead,
  explainCellule,
  type ExplicationCellule,
  findContributions,
} from '@pilote/kpilote-shared/valeursCombinaison'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'

import { type CelluleTarget, modalitesOf, serieKey } from '@/lib/axes/tableauValeurs'
import { indicateurValeursQueryOptions } from '@/queries/indicateurs'

type ExplicationParams = {
  indicateurId: string
  // L'individu du tableau : clé de la lecture tant qu'aucune cellule n'est choisie.
  individuId: string
  celluleOf: (target: CelluleTarget) => CelluleValeur
  axeIndexByModalite: ReadonlyMap<string, number>
}

const targetKeyOf = (target: CelluleTarget | null): string | null =>
  target ? `${serieKey(target)}@${target.periode}` : null

// Où en est la lecture des contributions d'une cellule calculée.
const contributionsReadOf = ({
  detail,
  target,
  cellule,
}: {
  detail: { data: ValeurAvancementListApiModel | undefined; isError: boolean }
  target: CelluleTarget
  cellule: CelluleValeur
}): ContributionsRead => {
  if (detail.isError) return { status: 'unavailable' }
  if (!detail.data || !cellule.point) return { status: 'pending' }
  return findContributions({
    valeurs: detail.data.items,
    individu: target.individu,
    date: cellule.point.date,
  })
}

// Les contributions d'une valeur calculée se lisent à la demande, pour la seule cellule
// expliquée : sur la série complète de son individu et de sa combinaison.
const useExplicationOf = ({
  indicateurId,
  individuId,
  celluleOf,
  axeIndexByModalite,
  target,
}: ExplicationParams & { target: CelluleTarget | null }): {
  cellule: CelluleValeur | null
  explication: ExplicationCellule | null
} => {
  const cellule = target ? celluleOf(target) : null
  const detail = useQuery({
    ...indicateurValeursQueryOptions(
      indicateurId,
      target?.individu ?? individuId,
      modalitesOf(target?.ids ?? []),
    ),
    enabled: cellule?.point?.type === 'derivee',
  })
  if (!target || !cellule) return { cellule: null, explication: null }
  const read = contributionsReadOf({ detail, target, cellule })
  return {
    cellule,
    explication: explainCellule({ cellule, ids: target.ids, axeIndexByModalite, read }),
  }
}

// L'explication que montre la barre de formule. Elle ne change que lorsque celle de la cellule
// choisie est prête : pendant la lecture de ses contributions, la barre garde l'explication
// précédente au lieu de passer par un message de chargement, qui la ferait changer de hauteur
// deux fois de suite.
export const useCelluleExplication = ({
  active,
  ...params
}: ExplicationParams & { active: CelluleTarget | null }): {
  target: CelluleTarget | null
  cellule: CelluleValeur | null
  explication: ExplicationCellule | null
  // La cellule choisie attend ses contributions : la barre montre encore la précédente.
  isWaiting: boolean
} => {
  const [explained, setExplained] = useState<CelluleTarget | null>(null)
  const next = useExplicationOf({ ...params, target: active })
  const isWaiting = next.explication?.kind === 'pending'
  if (!isWaiting && targetKeyOf(explained) !== targetKeyOf(active)) setExplained(active)
  const target = isWaiting ? explained : active
  const shown = useExplicationOf({ ...params, target })
  return { target, ...shown, isWaiting }
}
