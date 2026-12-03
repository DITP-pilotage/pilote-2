import type { ReactNode } from 'react'

import { Heading, Text } from './Typography'
import { clsxm } from './clsxm'

type SectionTone = 'plain' | 'tinted' | 'card'

type SectionProps = {
  /** Ancre de la section, pour un lien profond (`#id`). */
  id?: string
  kicker?: ReactNode
  title?: ReactNode
  /** Nombre d'éléments de la section, écrit en gris à côté du titre. */
  count?: number | undefined
  description?: ReactNode
  toolbar?: ReactNode
  tone?: SectionTone
  children: ReactNode
}

const toneClasses: Record<SectionTone, string> = {
  plain: '',
  tinted: 'rounded-lg bg-surface-tinted p-8 sm:p-10',
  card: 'rounded-lg bg-surface p-6 sm:p-8 border border-border',
}

export function Section({
  id,
  kicker,
  title,
  count,
  description,
  toolbar,
  tone = 'card',
  children,
}: SectionProps) {
  const hasHeader = kicker || title || description || toolbar
  return (
    // Marge de défilement : une ancre ne glisse pas la section sous l'en-tête collant de
    // l'application ni sous la barre de contexte collante de la page (56 + 48 px).
    <section id={id} className={clsxm('scroll-mt-28 space-y-3.5', toneClasses[tone])}>
      {hasHeader && (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
          <div>
            {kicker && (
              <Text as="span" variant="kicker">
                {kicker}
              </Text>
            )}
            {/* Le nombre reste hors du titre : le nom accessible de la section ne change
                pas avec son contenu. */}
            {title && (
              <div className="flex items-baseline gap-1.5">
                <Heading as="h2" size="md">
                  {title}
                </Heading>
                {count !== undefined && (
                  <span className="text-sm tabular-nums text-text-subtle">{count}</span>
                )}
              </div>
            )}
            {description && (
              <Text tone="muted" className="mt-0.5 text-[13px] leading-[18px]">
                {description}
              </Text>
            )}
          </div>
          {toolbar && <div className="shrink-0">{toolbar}</div>}
        </div>
      )}
      <div>{children}</div>
    </section>
  )
}
