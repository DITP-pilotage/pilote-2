import { clsx, type ClassValue } from 'clsx'
import { extendTailwindMerge } from 'tailwind-merge'

// Les tokens de `theme.css` que tailwind-merge ne connaît pas. Sans eux, il range
// `text-ui` parmi les couleurs et le retire derrière un `text-text-muted`.
const twMerge = extendTailwindMerge({
  extend: {
    theme: {
      text: [
        '2xs',
        'ui',
        'brand',
        'title',
        'metric',
        'metric-lg',
        'display-sm',
        'display-md',
        'display-lg',
        'display-xl',
      ],
      shadow: ['raised', 'field', 'field-search', 'popover', 'palette', 'dialog', 'row-current'],
      spacing: ['app-header', 'control', 'stickybar', 'row-dense', 'sticky-offset'],
      container: ['palette', 'dialog', 'comment'],
    },
  },
})

export function clsxm(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs))
}
