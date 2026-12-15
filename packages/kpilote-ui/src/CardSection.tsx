import type { ReactNode } from 'react'

import { Text } from './Typography'
import { clsxm } from './clsxm'

type CardSectionProps = {
  /** Nom de la rubrique, en casse normale : les capitales viennent du style. */
  label: ReactNode
  /** Ce qui précise le libellé, à sa suite : un référentiel, une modalité, une unité. */
  details?: string | undefined
  /** À la suite du libellé : l'état que la rubrique résume. */
  badge?: ReactNode
  /** En regard du libellé, à droite : un pourcentage, un statut, une action. */
  aside?: ReactNode
  children?: ReactNode
}

// Rubrique d'une carte : un libellé en petites capitales, puis son contenu. C'est la seule
// façon de nommer une donnée dans une carte ou une synthèse : la même information porte
// le même libellé, à la même place, d'un écran à l'autre. Les rubriques s'empilent dans
// un `CardSectionStack`, qui porte leur espacement.
export function CardSection({ label, details, badge, aside, children }: CardSectionProps) {
  return (
    <div className="flex min-w-0 flex-col">
      <div className="flex items-center justify-between gap-3">
        {/* Badge et action tiennent dans la hauteur du libellé, même s'ils sont plus hauts que
            lui : deux rubriques côte à côte gardent leurs libellés alignés. */}
        <div className="flex min-w-0 items-center gap-3">
          <Text as="p" variant="eyebrow">
            {label}
            {details ? (
              <span className="ml-1.5 font-normal normal-case tracking-normal">{details}</span>
            ) : null}
          </Text>
          {badge ? <div className="flex h-4 shrink-0 items-center">{badge}</div> : null}
        </div>
        {aside ? <div className="flex h-4 shrink-0 items-center">{aside}</div> : null}
      </div>
      {/* Côte à côte dans une grille, deux rubriques de hauteurs inégales alignent leurs
          libellés en haut et leurs contenus en bas. */}
      {children ? (
        // Un badge dépasse sous la ligne du libellé : le contenu s'en écarte d'autant.
        <div className={clsxm('mt-auto', badge ? 'pt-3' : 'pt-1.5')}>{children}</div>
      ) : null}
    </div>
  )
}
