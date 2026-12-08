import { describe, expect, it } from 'vitest'

import { clsxm } from './clsxm'

describe('clsxm', () => {
  it('garde une taille du thème à côté d’une couleur de texte', () => {
    expect(clsxm('text-ui', 'text-text-muted')).toBe('text-ui text-text-muted')
    expect(clsxm('text-display-md', 'text-primary')).toBe('text-display-md text-primary')
  })

  it('remplace une taille du thème par une autre taille', () => {
    expect(clsxm('text-ui', 'text-sm')).toBe('text-sm')
  })

  it('remplace une ombre du thème par une autre ombre', () => {
    expect(clsxm('shadow-popover', 'shadow-dialog')).toBe('shadow-dialog')
  })

  it('garde un gabarit du thème à côté d’un espacement voisin', () => {
    expect(clsxm('min-h-row-dense', 'py-1')).toBe('min-h-row-dense py-1')
    expect(clsxm('h-app-header', 'h-8')).toBe('h-8')
  })
})
