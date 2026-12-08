// Milieu de l'axe : la place d'une valeur quand toutes sont égales (un seul individu,
// ou la même valeur partout), faute d'écart à représenter.
const POSITION_SANS_ECART = 0.5

// L'axe va du minimum au maximum observés, pas de zéro : des valeurs proches se
// distinguent au lieu de s'aligner toutes au bout d'une barre. Une valeur hors de l'axe
// (une médiane calculée sur un autre périmètre) s'arrête à son bord.
export const positionOf = ({
  valeur,
  min,
  max,
}: {
  valeur: number
  min: number
  max: number
}): number => {
  if (min === max) return POSITION_SANS_ECART
  return Math.min(1, Math.max(0, (valeur - min) / (max - min)))
}

export const toPercent = (position: number): string => `${position * 100}%`

// Un libellé posé sur son repère. L'axe des points a une marge de 1,25 pas de chaque
// côté : la position se mesure sur la même largeur. Le décalage suit la position (0 % à
// gauche, 100 % à droite) : le libellé reste dans l'axe, collé au repère du côté où il
// y a de la place.
export const labelStyleOnAxe = (position: number): { left: string; transform: string } => ({
  left: `calc(var(--spacing) * 1.25 + (100% - var(--spacing) * 2.5) * ${position})`,
  transform: `translateX(${-position * 100}%)`,
})
