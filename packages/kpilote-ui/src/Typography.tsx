import { createElement, type ReactNode } from 'react'

import { clsxm } from './clsxm'

type HeadingSize =
  'eyebrow' | 'sm' | 'md' | 'lg' | 'xl' | 'display-sm' | 'display-md' | 'display-lg' | 'display-xl'
type HeadingTone = 'neutral' | 'muted' | 'subtle' | 'primary'
type HeadingAs = 'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'h6' | 'p' | 'span' | 'div'

type HeadingProps = {
  size?: HeadingSize
  as?: HeadingAs
  tone?: HeadingTone
  children: ReactNode
  className?: string
  // Infobulle native, par exemple le texte complet d'un titre tronqué.
  title?: string | undefined
  // Pour nommer une zone par son titre (`aria-labelledby`).
  id?: string | undefined
}

// Petites capitales : le seul style de libellé en majuscules de l'application. Il nomme
// une rubrique (`CardSection`), un bloc ou un groupe ; jamais une phrase. Le texte reste
// écrit en casse normale dans le code, un lecteur d'écran ne l'épelle pas.
const EYEBROW_CLASS_NAME = 'text-xs font-bold uppercase tracking-wide'

// Les trois niveaux de titre d'une page : `sm` pour un bloc (14/20), `md` pour une
// section (20/28), `lg` pour la page (32/40, 24/32 sur mobile). Les tailles `xl` et `display-*`
// restent pour les pages hors application (accueil public, connexion, pages légales).
const headingSizeClasses: Record<HeadingSize, string> = {
  eyebrow: EYEBROW_CLASS_NAME,
  sm: 'text-sm font-bold',
  md: 'text-xl font-bold',
  lg: 'text-2xl font-bold sm:text-title',
  xl: 'text-3xl font-bold tracking-tight sm:text-4xl',
  'display-sm': 'text-3xl font-bold tracking-tight sm:text-display-sm',
  'display-md': 'text-display-sm sm:text-display-md',
  'display-lg': 'text-display-md sm:text-display-lg',
  'display-xl': 'text-display-lg sm:text-display-xl',
}

const headingToneClasses: Record<HeadingTone, string> = {
  neutral: 'text-text',
  muted: 'text-text-muted',
  subtle: 'text-text-subtle',
  primary: 'text-primary',
}

export function Heading({
  size = 'md',
  as = 'h2',
  tone = 'neutral',
  children,
  className,
  title,
  id,
}: HeadingProps) {
  return createElement(
    as,
    {
      className: clsxm(headingSizeClasses[size], headingToneClasses[tone], className),
      title,
      id,
    },
    children,
  )
}

type TextVariant = 'body' | 'lead' | 'caption' | 'kicker' | 'eyebrow'
type TextTone = 'neutral' | 'muted' | 'subtle' | 'primary' | 'positive' | 'negative'
type TextWeight = 'normal' | 'medium' | 'bold' | 'semibold'
type TextAs = 'p' | 'span' | 'div' | 'label' | 'dt' | 'dd' | 'li'

type TextProps = {
  variant?: TextVariant
  tone?: TextTone
  weight?: TextWeight
  as?: TextAs
  children: ReactNode
  className?: string
}

const textVariantClasses: Record<TextVariant, string> = {
  body: 'text-sm leading-relaxed',
  lead: 'text-lg leading-relaxed',
  caption: 'text-xs leading-normal',
  // Libellé d'un bloc ou d'une donnée : casse normale, gris, sans interlettrage.
  kicker: 'text-ui',
  eyebrow: EYEBROW_CLASS_NAME,
}

const textToneClasses: Record<TextTone, string> = {
  neutral: 'text-text',
  muted: 'text-text-muted',
  subtle: 'text-text-subtle',
  primary: 'text-primary',
  positive: 'text-emerald-600',
  negative: 'text-rose-600',
}

const textWeightClasses: Record<TextWeight, string> = {
  normal: 'font-normal',
  medium: 'font-medium',
  bold: 'font-bold',
  // Marianne n'existe pas en 600 : « semibold » s'est toujours affiché en 700. La valeur
  // reste acceptée pour les appelants existants.
  semibold: 'font-bold',
}

const textVariantDefaults: Record<TextVariant, { tone: TextTone; weight: TextWeight }> = {
  body: { tone: 'neutral', weight: 'normal' },
  lead: { tone: 'muted', weight: 'normal' },
  caption: { tone: 'muted', weight: 'normal' },
  kicker: { tone: 'muted', weight: 'medium' },
  eyebrow: { tone: 'subtle', weight: 'bold' },
}

export function Text({ variant = 'body', tone, weight, as = 'p', children, className }: TextProps) {
  const defaults = textVariantDefaults[variant]
  return createElement(
    as,
    {
      className: clsxm(
        textVariantClasses[variant],
        textToneClasses[tone ?? defaults.tone],
        textWeightClasses[weight ?? defaults.weight],
        className,
      ),
    },
    children,
  )
}
