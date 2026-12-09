import { clsxm } from './clsxm'

type HatchedTone = 'danger' | 'warning'

// Piste commune à `HatchedBar` et `ProgressBar` : un trait fin, pour que la barre
// accompagne le pourcentage sans le dominer.
export const BAR_TRACK_CLASS_NAME = 'h-1 overflow-hidden rounded-xs'

const hatchClasses: Record<HatchedTone, string> = {
  danger: 'bg-hatched-red-marianne',
  warning: 'bg-hatched-warning',
}

// Piste hachurée, de la taille d'une `ProgressBar` : une mesure attendue qui manque
// ou ne se calcule pas. Ce n'est pas une `progressbar` pour un lecteur d'écran, qui
// l'annoncerait comme un chargement en cours : `label` dit ce qui manque.
export function HatchedBar({
  tone,
  label,
  className,
}: {
  tone: HatchedTone
  label: string
  className?: string | undefined
}) {
  return (
    <div
      role="img"
      aria-label={label}
      className={clsxm(BAR_TRACK_CLASS_NAME, hatchClasses[tone], className)}
    />
  )
}
