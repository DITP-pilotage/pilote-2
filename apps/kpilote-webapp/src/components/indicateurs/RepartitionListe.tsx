import { ArrowDown, ArrowUp } from 'lucide-react'
import { type ReactNode } from 'react'

import { formatNombreIndividus } from '@/components/indicateurs/individusAvecValeur'
import { Card } from '@pilote/kpilote-ui/Card'
import { EmptyState } from '@pilote/kpilote-ui/EmptyState'
import { Text } from '@pilote/kpilote-ui/Typography'
import { clsxm } from '@pilote/kpilote-ui/clsxm'

export type SensTri = 'asc' | 'desc'

const LIBELLE_SENS: Record<SensTri, string> = {
  asc: 'ordre croissant',
  desc: 'ordre décroissant',
}

export function EnTeteTri({
  actif,
  sens,
  onClick,
  children,
}: {
  actif: boolean
  sens: SensTri | null
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      aria-pressed={actif}
      onClick={onClick}
      className={clsxm(
        'inline-flex items-center gap-1 text-xs font-bold text-text hover:text-primary hover:underline',
        actif && 'text-primary',
      )}
    >
      {children}
      {sens === 'asc' ? <ArrowUp aria-hidden className="size-3.5" /> : null}
      {sens === 'desc' ? <ArrowDown aria-hidden className="size-3.5" /> : null}
      {sens ? <span className="sr-only">, {LIBELLE_SENS[sens]}</span> : null}
    </button>
  )
}

export type RepartitionListeLigne = {
  individuId: string
  nom: string
  /** À droite du nom : la valeur, le niveau de confiance… */
  detail: ReactNode
  /** Sous le nom, sur toute la largeur : une barre de valeur. */
  complement?: ReactNode
}

// Cadre commun des répartitions par individu (valeurs, niveaux de confiance) :
// titre, nombre d'individus, en-têtes de tri, liste qui défile et individu affiché
// mis en évidence. Un clic sur une ligne sélectionne l'individu.
export function RepartitionListe({
  titre,
  enTetes,
  lignes,
  individuId,
  emptyTitle,
  onSelect,
}: {
  titre: string
  /** Boutons de tri, répartis entre les deux bords. */
  enTetes: ReactNode
  lignes: ReadonlyArray<RepartitionListeLigne>
  /** Individu affiché sur la fiche : sa ligne est mise en évidence. */
  individuId: string
  emptyTitle: string
  onSelect: (individuId: string) => void
}) {
  return (
    <Card kicker={titre} className="overflow-hidden">
      {lignes.length === 0 ? (
        <EmptyState title={emptyTitle} />
      ) : (
        <>
          <Text tone="muted" className="-mt-2">
            {formatNombreIndividus(lignes.length)}
          </Text>
          <div className="-mx-6 mt-4 flex justify-between border-y border-border bg-surface-muted px-6 py-2.5 sm:-mx-8 sm:px-8">
            {enTetes}
          </div>
          {/* Hauteur bornée sur celle de la carte voisine : une longue liste défile dans le
              bloc. Les marges négatives, compensées par le padding des lignes, étendent le
              survol d'un bord à l'autre et collent la barre de défilement au bord de la carte. */}
          <ul className="-mx-6 -mb-6 max-h-[560px] overflow-y-auto pb-6 sm:-mx-8 sm:-mb-8 sm:pb-8">
            {lignes.map((ligne) => {
              const isCurrent = ligne.individuId === individuId
              return (
                <li key={ligne.individuId}>
                  <button
                    type="button"
                    aria-current={isCurrent ? 'true' : undefined}
                    onClick={() => onSelect(ligne.individuId)}
                    className={clsxm(
                      'block w-full border-b border-border px-6 py-2.5 text-left hover:bg-surface-muted sm:px-8',
                      isCurrent && 'bg-surface-tinted',
                    )}
                  >
                    <span className="flex items-center justify-between gap-4 text-sm">
                      <span className={clsxm(isCurrent && 'font-bold text-primary')}>
                        {ligne.nom}
                      </span>
                      {ligne.detail}
                    </span>
                    {ligne.complement}
                  </button>
                </li>
              )
            })}
          </ul>
        </>
      )}
    </Card>
  )
}
