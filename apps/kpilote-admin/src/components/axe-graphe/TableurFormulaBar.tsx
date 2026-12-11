import { type FonctionAgregationAxe } from '@pilote/kpilote-shared/axe'
import { FormulaBar } from '@pilote/kpilote-ui/FormulaBar'

import { TableurExplanation } from '@/components/axe-graphe/TableurExplanation'
import { type Arbre } from '@/lib/axeArbre'
import { type Cellule, PERIODES, type SaisiesSerie } from '@/lib/axeSerie'
import { type CelluleRef } from '@/lib/axeTableur'

export function TableurFormulaBar({
  arbre,
  active,
  fonction,
  saisies,
  serie,
}: {
  arbre: Arbre
  active: CelluleRef | null
  fonction: FonctionAgregationAxe
  saisies: SaisiesSerie
  serie: Map<string, Cellule[]>
}) {
  const node = active ? arbre.get(active.id) : undefined
  const reference = node && active ? `${node.nom} · ${PERIODES[active.index]}` : 'Aucune cellule'
  return (
    <FormulaBar reference={reference}>
      {node && active ? (
        <TableurExplanation
          arbre={arbre}
          node={node}
          index={active.index}
          fonction={fonction}
          saisies={saisies}
          serie={serie}
        />
      ) : (
        <span className="text-text-muted">
          Cliquez sur une cellule pour voir d’où vient sa valeur : ses sources s’allument en bleu.
        </span>
      )}
    </FormulaBar>
  )
}
