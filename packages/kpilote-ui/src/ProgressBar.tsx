import { Progress } from 'radix-ui'

import { clsxm } from './clsxm'

type ProgressTone = 'primary' | 'neutral'

const barToneClasses: Record<ProgressTone, string> = {
  primary: 'bg-primary',
  neutral: 'bg-text-muted',
}

export function ProgressBar({
  value,
  label,
  tone = 'primary',
  className,
}: {
  value: number
  label: string
  tone?: ProgressTone
  className?: string
}) {
  const clamped = Math.min(100, Math.max(0, value))
  return (
    <Progress.Root
      value={clamped}
      max={100}
      aria-label={label}
      // Trait fin sur piste neutre : la barre accompagne le pourcentage, elle ne le domine pas.
      className={clsxm('h-1 overflow-hidden rounded-xs bg-border', className)}
    >
      <Progress.Indicator
        className={clsxm(
          'h-full rounded-xs transition-transform duration-300',
          barToneClasses[tone],
        )}
        style={{ transform: `translateX(-${100 - clamped}%)` }}
      />
    </Progress.Root>
  )
}
