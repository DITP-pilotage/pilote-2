import { Component, type ReactNode } from 'react'

// Les compteurs viennent du calcul le plus lourd du tableau de bord : s'il échoue,
// seul le bloc le dit, la liste « Mes indicateurs » reste affichée.
export class SituationCountsErrorBoundary extends Component<
  { fallback: ReactNode; children: ReactNode },
  { failed: boolean }
> {
  override state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  override render() {
    if (this.state.failed) return this.props.fallback
    return this.props.children
  }
}
