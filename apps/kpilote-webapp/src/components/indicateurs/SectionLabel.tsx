import { type ReactNode } from 'react'

// Titre d'une section d'indicateur (« Évolution », « Cible »), en petites capitales
// grises. Le texte s'écrit en casse normale, un lecteur d'écran le lit ainsi.
export function SectionLabel({ children }: { children: ReactNode }) {
  return <p className="text-section-label uppercase text-text-muted">{children}</p>
}
