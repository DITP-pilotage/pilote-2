import { Progress } from 'radix-ui'

import { clsxm } from './clsxm'

type ProgressTone = 'primary' | 'neutral'

const trackToneClasses: Record<ProgressTone, string> = {
  primary: 'bg-primary/20',
  neutral: 'bg-text-muted/20',
}

const barToneClasses: Record<ProgressTone, string> = {
  primary: 'bg-primary',
  neutral: 'bg-text-muted',
}

const TRACK_CLASS_NAME = 'h-2 overflow-hidden rounded-full'

// `value` à null : la progression est attendue mais ne se calcule pas. La piste est
// hachurée et sans indicateur, car une barre vide se lirait « 0 % ». Ce n'est pas
// une `progressbar` pour un lecteur d'écran : sans valeur, il l'annoncerait comme
// un chargement en cours.
export function ProgressBar({
  value,
  label,
  tone = 'primary',
  className,
}: {
  value: number | null
  label: string
  tone?: ProgressTone
  className?: string
}) {
  if (value === null) {
    return (
      <div
        role="img"
        aria-label={label}
        className={clsxm(TRACK_CLASS_NAME, 'bg-hatched-red-marianne', className)}
      />
    )
  }
  const clamped = Math.min(100, Math.max(0, value))
  return (
    <Progress.Root
      value={clamped}
      max={100}
      aria-label={label}
      className={clsxm(TRACK_CLASS_NAME, trackToneClasses[tone], className)}
    >
      <Progress.Indicator
        className={clsxm(
          'h-full rounded-full transition-transform duration-300',
          barToneClasses[tone],
        )}
        style={{ transform: `translateX(-${100 - clamped}%)` }}
      />
    </Progress.Root>
  )
}
