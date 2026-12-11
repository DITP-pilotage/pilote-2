import {
  type CelluleValeur,
  type ExplicationCellule as Explication,
  type TermeExplication,
} from '@pilote/kpilote-shared/valeursCombinaison'

import { pluralize } from '@pilote/kpilote-shared/texte'

import { AgregatExplication } from '@/components/indicateurs/tableau-valeurs/AgregatExplication'
import { orderTermes } from '@/lib/axes/explicationCellule'
import { type AxeTableau } from '@/lib/axes/tableauValeurs'
import { formatMoisAnneeLongFr, formatNumberFr } from '@/lib/format'

export function ExplicationCellule({
  axes,
  explication,
  cellule,
  periode,
  nomOfIndividu,
}: {
  axes: ReadonlyArray<AxeTableau>
  explication: Explication | null
  cellule: CelluleValeur | null
  periode: string | null
  nomOfIndividu: (individuId: string) => string
}) {
  if (!explication || !cellule || !periode) {
    return (
      <span className="text-text-muted">
        Cliquez sur une cellule pour voir d’où vient sa valeur : ses sources s’allument en bleu.
      </span>
    )
  }
  const month = formatMoisAnneeLongFr(periode)
  // Sans axe, il n'y a pas de combinaison à nommer : la cellule est celle de l'individu.
  const hasAxes = axes.length > 0
  switch (explication.kind) {
    case 'saisie':
      return (
        <span>
          Valeur saisie en {month} : <strong>{formatNumberFr(explication.valeur)}</strong>.
          {hasAxes ? ' Une modalité feuille sur chaque axe : rien ne la calcule.' : null}
        </span>
      )
    case 'reportee':
      return (
        <span>
          Rien de saisi en {month} : la dernière valeur saisie (
          {formatMoisAnneeLongFr(explication.date)}),{' '}
          <strong>{formatNumberFr(explication.valeur)}</strong>, est reportée.
        </span>
      )
    case 'manquante':
      return (
        <span className="text-warning">
          Pas encore de valeur en {month} : {hasAxes ? 'cette combinaison' : 'cet individu'} n’en a
          qu’à des périodes suivantes.
        </span>
      )
    case 'pending':
      return <span className="text-text-muted">Chargement des contributions…</span>
    case 'unavailable':
      return <span className="text-text-muted">Le détail de ce calcul n’a pas pu être chargé.</span>
    case 'absente':
      return (
        <span className="text-text-muted">
          {hasAxes
            ? 'Aucune valeur : cette combinaison n’existe pas pour cet individu.'
            : 'Aucune valeur : cet individu n’en a jamais eu.'}{' '}
          Cela ne compte ni comme 0, ni comme une valeur manquante.
        </span>
      )
    case 'axe': {
      const axe = axes[explication.axeIndex]
      const nomOf = (terme: TermeExplication) =>
        axe?.tree.get(terme.ids[explication.axeIndex] ?? '')?.nom ?? ''
      return (
        <AgregatExplication
          fonction={explication.fonction}
          subject={`${explication.termes.length} ${pluralize({
            count: explication.termes.length,
            singular: 'modalité',
            plural: 'modalités',
          })} de l’axe ${axe?.nom ?? ''}`}
          precision={`axe ${explication.axeIndex + 1}, le dernier déclaré encore à préciser`}
          termes={orderTermes({
            termes: explication.termes,
            fonction: explication.fonction,
            nomOf,
          })}
          cellule={cellule}
          computedDate={explication.date}
          periode={periode}
        />
      )
    }
    case 'individus':
      return (
        <AgregatExplication
          fonction={explication.fonction}
          subject={`${explication.termes.length} ${pluralize({
            count: explication.termes.length,
            singular: 'individu enfant',
            plural: 'individus enfants',
          })}`}
          termes={orderTermes({
            termes: explication.termes,
            fonction: explication.fonction,
            nomOf: (terme) => nomOfIndividu(terme.individu),
          })}
          cellule={cellule}
          computedDate={explication.date}
          periode={periode}
        />
      )
  }
}
