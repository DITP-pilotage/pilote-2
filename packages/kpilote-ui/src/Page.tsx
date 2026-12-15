import type { ReactNode } from 'react'

import { Heading, Text } from './Typography'
import { clsxm } from './clsxm'

type PageProps = {
  kicker?: ReactNode
  title: ReactNode
  /** Précision posée à côté du titre, en gris : un identifiant, par exemple. */
  titleHint?: ReactNode
  titleTone?: 'neutral' | 'primary'
  titleSize?: 'lg' | 'title-lg'
  description?: ReactNode
  back?: ReactNode
  actions?: ReactNode
  stickybar?: ReactNode
  children: ReactNode
}

// Barre de contexte d'une page (sélecteurs de périmètre) : 48 px, opaque, séparée du
// contenu par un filet. Collante à partir de la tablette, sous l'en-tête de
// l'application, de hauteur fixe (`--spacing-app-header`) ; sur
// mobile, elle occuperait une trop grande part de l'écran. Elle déborde sur le padding
// de la page pour que son fond masque le contenu qui défile dessous.
export function PageStickybar({
  children,
  className,
}: {
  children: ReactNode
  className?: string
}) {
  return (
    <div
      className={clsxm(
        'z-20 -mx-6 flex min-h-stickybar flex-wrap items-center gap-x-5 gap-y-2 border-b border-border bg-surface px-6 py-1.5 sm:-mx-8 sm:px-8',
        'md:sticky md:top-app-header',
        className,
      )}
    >
      {children}
    </div>
  )
}

export function Page({
  kicker,
  title,
  titleHint,
  titleTone = 'neutral',
  titleSize = 'lg',
  description,
  back,
  actions,
  stickybar,
  children,
}: PageProps) {
  return (
    <div>
      {/* flex : le lien prend sa propre hauteur, pas celle d'une ligne de texte du corps. */}
      {back && <div className="mb-2 flex">{back}</div>}
      <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
        <div className="min-w-0 max-w-3xl">
          {kicker && (
            <Text as="span" variant="kicker">
              {kicker}
            </Text>
          )}
          {/* Un titre long tient sur deux lignes, coupé par « … » ; le texte complet reste en
              infobulle native. */}
          <Heading
            as="h1"
            size={titleSize}
            tone={titleTone}
            className="line-clamp-2 text-balance break-words"
            title={typeof title === 'string' ? title : undefined}
          >
            {title}
            {/* L'espace sépare le titre de sa précision pour un lecteur d'écran. */}
            {titleHint && (
              <>
                {' '}
                <span className="ml-1 text-ui font-normal tracking-normal text-text-subtle">
                  {titleHint}
                </span>
              </>
            )}
          </Heading>
          {description && (
            <Text tone="muted" className="mt-0.5 text-ui">
              {description}
            </Text>
          )}
        </div>
        {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
      </header>
      {/* Le filet qui ferme l'en-tête de page n'appartient pas à la barre : collée sous
          l'en-tête de l'application, elle ne double pas son filet. */}
      {stickybar && (
        <>
          <div aria-hidden className="-mx-6 mt-4 border-b border-border sm:-mx-8" />
          <PageStickybar>{stickybar}</PageStickybar>
        </>
      )}
      <div className={clsxm('space-y-10', stickybar ? 'pt-7' : 'pt-4')}>{children}</div>
    </div>
  )
}
