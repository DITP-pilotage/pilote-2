// Faire apparaître un élément dans une zone qui défile, sans faire défiler la page :
// `scrollIntoView` déplacerait aussi la fenêtre jusqu'à la zone.

export type ScrollArea = {
  scrollTop: number
  /** Hauteur visible de la zone. */
  clientHeight: number
  /** Hauteur d'un en-tête collé en haut, qui masque le début de la zone visible. */
  stickyTop: number
}

export type ScrollTarget = {
  /** Position de l'élément depuis le haut du contenu de la zone. */
  offsetTop: number
  height: number
}

// `null` quand l'élément est déjà entièrement visible : on ne bouge pas la liste sous les
// yeux de l'utilisateur. Sinon, l'élément vient au milieu de la partie visible, avec ses
// voisins de part et d'autre.
export const scrollTopToReveal = ({
  area,
  target,
}: {
  area: ScrollArea
  target: ScrollTarget
}): number | null => {
  const visibleTop = area.scrollTop + area.stickyTop
  const visibleBottom = area.scrollTop + area.clientHeight
  const isVisible =
    target.offsetTop >= visibleTop && target.offsetTop + target.height <= visibleBottom
  if (isVisible) return null
  const visibleHeight = area.clientHeight - area.stickyTop
  return Math.max(0, target.offsetTop - area.stickyTop - (visibleHeight - target.height) / 2)
}

// Le DOM, autour du calcul : la zone `container` défile pour montrer `element`.
export const revealWithin = ({
  container,
  element,
  stickyTop,
}: {
  container: HTMLElement
  element: HTMLElement
  stickyTop: number
}): void => {
  const offsetTop =
    element.getBoundingClientRect().top -
    container.getBoundingClientRect().top +
    container.scrollTop
  const top = scrollTopToReveal({
    area: { scrollTop: container.scrollTop, clientHeight: container.clientHeight, stickyTop },
    target: { offsetTop, height: element.offsetHeight },
  })
  if (top !== null) container.scrollTo({ top, behavior: 'smooth' })
}
