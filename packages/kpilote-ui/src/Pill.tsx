import { type ReactNode } from 'react'

import { clsxm } from './clsxm'

export type PillTone = 'success' | 'warning' | 'error' | 'info' | 'neutral'

// Texte foncé de chaque famille : au moins 4,5:1 sur son fond tinté (RGAA 3.2).
const pillToneClasses: Record<PillTone, string> = {
  success: 'bg-success-tinted text-success',
  warning: 'bg-warning-tinted text-warning',
  error: 'bg-error-tinted text-error',
  info: 'bg-primary-tinted text-primary',
  neutral: 'bg-surface-muted text-text-muted',
}

// Pastille tintée générique (tendance, écart à la médiane…). Reprend le pattern
// de `BadgeStatut` : angles de 4 px (`fr-badge`), fond tinté + texte de la même famille de couleur.
export function Pill({
  tone = 'neutral',
  className,
  children,
}: {
  tone?: PillTone
  className?: string
  children: ReactNode
}) {
  return (
    <span
      className={clsxm(
        'inline-flex items-center gap-1.5 rounded-md align-top px-2 py-1 text-xs font-bold',
        pillToneClasses[tone],
        className,
      )}
    >
      {children}
    </span>
  )
}
