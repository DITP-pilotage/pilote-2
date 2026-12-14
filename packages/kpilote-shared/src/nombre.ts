// Lecture d'un nombre de fichier, en convention française ou anglo-saxonne.
// Renvoie `null` si la cellule n'est pas un nombre.

// Le dernier séparateur rencontré (`.` ou `,`) est le séparateur décimal,
// l'autre sépare les milliers. Ambiguïté assumée : `1.234` se lit 1,234.
const normalizeSeparators = (texte: string): string => {
  const lastPoint = texte.lastIndexOf('.')
  const lastVirgule = texte.lastIndexOf(',')
  const hasPoint = lastPoint !== -1
  const hasVirgule = lastVirgule !== -1
  if (hasPoint && hasVirgule) {
    return lastVirgule > lastPoint
      ? texte.replaceAll('.', '').replace(',', '.')
      : texte.replaceAll(',', '')
  }
  if (hasVirgule) return texte.replaceAll(',', '.')
  return texte
}

export const parseNombre = (value: string | number | null): number | null => {
  if (value === null) return null
  if (typeof value === 'number') return Number.isFinite(value) ? value : null

  // Blancs (insécables compris) et unités collées, fréquents dans les exports de tableur.
  const texte = normalizeSeparators(value.replaceAll(/\s/g, '').replaceAll(/[%€$£]/g, ''))
  if (texte === '') return null
  const nombre = Number(texte)
  return Number.isFinite(nombre) ? nombre : null
}

// Arrondit au nombre de chiffres significatifs demandé : 1 678 → 2 000 (1 chiffre),
// 0,456 → 0,46 (2 chiffres). Sert aux bornes lisibles d'une légende.
export const roundToSignificantDigits = ({
  value,
  digits,
}: {
  value: number
  digits: number
}): number => {
  if (value === 0) return 0
  return Number(value.toPrecision(digits))
}

// Écart signé écrit en français (au plus trois décimales, signe hors zéro). La webapp
// écrit les écarts avec ce formateur et l'interprétation en lit le signe : le nombre
// affiché et sa lecture favorable ou défavorable ne peuvent pas diverger.
export const DIFFERENCE_FR_FORMAT = new Intl.NumberFormat('fr-FR', { signDisplay: 'exceptZero' })

// Nombre de décimales écrites d'un nombre (62,4 → 1) : pour arrondir un résultat à
// la précision de sa valeur d'origine.
export const decimalsOf = (value: number): number => String(value).split('.')[1]?.length ?? 0
