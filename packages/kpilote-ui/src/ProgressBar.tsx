import { Progress } from 'radix-ui'

import { clsxm } from './clsxm'
import { BAR_TRACK_CLASS_NAME, HatchedBar } from './HatchedBar'

type ProgressTone = 'primary' | 'neutral'

const barToneClasses: Record<ProgressTone, string> = {
  primary: 'bg-primary',
  neutral: 'bg-text-subtle',
}

// `value` à null : la progression est attendue mais ne se calcule pas. La piste est
// hachurée et sans indicateur (`HatchedBar`), car une barre vide se lirait « 0 % ».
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
  if (value === null) return <HatchedBar tone="danger" label={label} className={className} />
  const clamped = Math.min(100, Math.max(0, value))
  return (
    <Progress.Root
      value={clamped}
      max={100}
      aria-label={label}
      className={clsxm(BAR_TRACK_CLASS_NAME, 'bg-border', className)}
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
