import { ArrowDown, ArrowUp } from 'lucide-react'
import { type ReactNode, useEffect, useRef } from 'react'

import { Card } from '@pilote/kpilote-ui/Card'
import { EmptyState } from '@pilote/kpilote-ui/EmptyState'
import { clsxm } from '@pilote/kpilote-ui/clsxm'

import { revealWithin } from '@/lib/scrollWithin'

export type SensTri = 'asc' | 'desc'

const LIBELLE_SENS: Record<SensTri, string> = {
  asc: 'ordre croissant',
  desc: 'ordre décroissant',
}

export function EnTeteTri({
  actif,
  sens,
  onClick,
  className,
  children,
}: {
  actif: boolean
  sens: SensTri | null
  onClick: () => void
  className?: string
  children: ReactNode
}) {
  return (
    <button
      type="button"
      aria-pressed={actif}
      onClick={onClick}
      className={clsxm(
        'inline-flex items-center gap-1 text-xs font-medium text-text-muted hover:text-text',
        actif && 'text-text',
        className,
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
  /** Cellules à droite du nom, dans les colonnes de la liste : la valeur, le niveau de confiance… */
  detail: ReactNode
}

// Cadre commun des répartitions par individu (valeurs, niveaux de confiance) : titre de
// bloc, en-tête de colonnes, liste qui défile et individu affiché marqué d'un trait bleu.
// Un clic sur une ligne sélectionne l'individu. Le nombre d'individus ne s'écrit pas
// ici : la section ou le titre du bloc le dit déjà.
export function RepartitionListe({
  titre,
  hint,
  colonnes,
  dense = false,
  fillHeight = false,
  enTetes,
  lignes,
  individuId,
  emptyTitle,
  onSelect,
}: {
  titre: string
  /** Précision à droite du titre : le nombre d'individus et l'unité, par exemple. */
  hint?: string | undefined
  /**
   * Colonnes de la grille (valeur CSS de `grid-template-columns`), communes à l'en-tête
   * et aux lignes. Chaque ligne est sa propre grille : des colonnes de largeur fixe ou
   * proportionnelle gardent leurs cellules alignées d'une ligne à l'autre.
   */
  colonnes: string
  /** Lignes de 34 px au lieu de 40 : pour une liste de chiffres, sans badge. */
  dense?: boolean
  /**
   * À côté d'une carte, sur deux colonnes : la liste prend la hauteur de sa voisine au
   * lieu d'imposer la sienne, et défile au-delà.
   */
  fillHeight?: boolean
  /** Cellules d'en-tête (boutons de tri), une par colonne. */
  enTetes: ReactNode
  lignes: ReadonlyArray<RepartitionListeLigne>
  /** Individu affiché sur la fiche : sa ligne est mise en évidence. */
  individuId: string
  emptyTitle: string
  onSelect: (individuId: string) => void
}) {
  const scrollAreaRef = useRef<HTMLDivElement>(null)
  const headerRef = useRef<HTMLDivElement>(null)

  // L'individu affiché reste visible dans la liste, qu'on l'ait choisi sur la carte, dans
  // le sélecteur de la fiche ou à l'ouverture : la liste défile jusqu'à lui, la page non.
  useEffect(() => {
    const container = scrollAreaRef.current
    const current = container?.querySelector<HTMLElement>('[aria-current="true"]')
    if (!container || !current) return
    revealWithin({ container, element: current, stickyTop: headerRef.current?.offsetHeight ?? 0 })
  }, [individuId])

  return (
    <Card
      title={titre}
      hint={hint}
      className={clsxm('min-w-0 overflow-hidden', fillHeight && 'lg:flex lg:flex-col')}
    >
      {lignes.length === 0 ? (
        <EmptyState title={emptyTitle} />
      ) : (
        // Une longue liste défile dans le bloc, la barre de défilement collée au bord du
        // cadre. Les marges négatives étendent l'en-tête et les lignes d'un bord à l'autre ;
        // leur padding réaligne le contenu sur le titre. À côté d'une carte, la zone ne
        // compte pas dans la hauteur de la rangée (h-0) : la carte la fixe, et la zone
        // remplit ce qui reste (grow). Seule, ou sous la carte, elle garde un plafond.
        <div
          ref={scrollAreaRef}
          className={clsxm(
            '-mx-4 -mb-4 max-h-147 overflow-y-auto',
            fillHeight && 'lg:h-0 lg:max-h-none lg:grow',
          )}
        >
          {/* L'en-tête défile dans le même conteneur que les lignes, collé en haut : une
              barre de défilement leur prend la même largeur, et leurs colonnes restent
              alignées. */}
          <div
            ref={headerRef}
            className={clsxm(
              'sticky top-0 z-10 grid items-center gap-x-4 border-b border-border bg-surface px-4',
              dense ? 'h-7' : 'h-8',
            )}
            style={{ gridTemplateColumns: colonnes }}
          >
            {enTetes}
          </div>
          <ul>
            {lignes.map((ligne) => {
              const isCurrent = ligne.individuId === individuId
              return (
                <li
                  key={ligne.individuId}
                  className="border-b border-border-subtle last:border-b-0"
                >
                  <button
                    type="button"
                    aria-current={isCurrent ? 'true' : undefined}
                    onClick={() => onSelect(ligne.individuId)}
                    className={clsxm(
                      'grid w-full items-center gap-x-4 px-4 text-left text-sm',
                      dense ? 'min-h-row-dense py-1' : 'min-h-10 py-1.5',
                      // Même marqueur dans les deux répartitions : fond teinté et trait bleu.
                      isCurrent ? 'bg-surface-tinted shadow-row-current' : 'hover:bg-surface-muted',
                    )}
                    style={{ gridTemplateColumns: colonnes }}
                  >
                    <span className={clsxm('truncate', isCurrent && 'font-medium')}>
                      {ligne.nom}
                    </span>
                    {ligne.detail}
                  </button>
                </li>
              )
            })}
          </ul>
        </div>
      )}
    </Card>
  )
}
