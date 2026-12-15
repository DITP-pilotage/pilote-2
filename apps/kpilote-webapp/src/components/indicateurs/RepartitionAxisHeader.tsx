import { type RepartitionAxe } from '@/components/indicateurs/repartitionLignes'
import { formatNumberFr } from '@/lib/format'

// En-tête de la colonne de l'axe : les bornes et la médiane, écrites une fois pour toutes
// les lignes. Le libellé de la médiane se centre sur son repère, mais reste borné entre le
// minimum et le maximum : proche d'une extrémité, il s'arrête contre la borne au lieu de la
// recouvrir. Le repère tracé sur chaque ligne garde, lui, la position exacte.
export function RepartitionAxisHeader({ axe }: { axe: RepartitionAxe }) {
  const medianeLabel = axe.mediane ? `médiane ${formatNumberFr(axe.mediane.valeur)}` : null
  // Place visée pour le bord gauche du libellé : son repère, moins la moitié de sa largeur
  // (environ 1ch par caractère) et l'écart entre deux libellés. Si elle tombe sous le
  // minimum, `min-w-min` l'emporte ; si le libellé bute sur le maximum, c'est cet espace qui
  // rétrécit, et le libellé ne se coupe qu'une fois l'espace épuisé (`shrink-999999`).
  const startWidth =
    axe.mediane && medianeLabel
      ? `calc(${axe.mediane.position * 100}% - ${medianeLabel.length / 2}ch - var(--spacing) * 2)`
      : undefined
  return (
    <span className="flex gap-x-2 whitespace-nowrap px-1.25 text-xs font-normal tabular-nums text-text-subtle">
      <span className="min-w-min shrink-999999" style={{ flexBasis: startWidth }}>
        {formatNumberFr(axe.min)}
      </span>
      {/* Sur un écran étroit, l'axe n'a pas la place d'un troisième libellé. */}
      {medianeLabel ? (
        <span className="hidden min-w-0 truncate sm:inline" title={medianeLabel}>
          {medianeLabel}
        </span>
      ) : null}
      <span className="ml-auto shrink-0">{formatNumberFr(axe.max)}</span>
    </span>
  )
}
