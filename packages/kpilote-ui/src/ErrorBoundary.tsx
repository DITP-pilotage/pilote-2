import { Component, type ReactNode } from 'react'

type ErrorBoundaryProps = {
  fallback: ReactNode
  // Quand la clé change (filtres, sélection), la limite se réarme et réessaie ses enfants.
  resetKey?: string | undefined
  children: ReactNode
}

type ErrorBoundaryState = { failed: boolean; resetKey: string | undefined }

// Une erreur de rendu reste dans son cadre : `fallback` remplace les enfants, le reste
// de la page s'affiche.
export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  override state: ErrorBoundaryState = { failed: false, resetKey: this.props.resetKey }

  static getDerivedStateFromError(): Partial<ErrorBoundaryState> {
    return { failed: true }
  }

  static getDerivedStateFromProps(
    props: ErrorBoundaryProps,
    state: ErrorBoundaryState,
  ): Partial<ErrorBoundaryState> | null {
    if (props.resetKey === state.resetKey) return null
    return { failed: false, resetKey: props.resetKey }
  }

  override render() {
    if (this.state.failed) return this.props.fallback
    return this.props.children
  }
}
