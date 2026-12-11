import { createContext, type ReactNode, useContext, useMemo, useState } from 'react'

/**
 * Commentaire à montrer dans l'historique. `request` change à chaque demande : un second
 * clic sur le même lien fait défiler de nouveau jusqu'à lui.
 */
export type CommentaireFocus = { commentaireId: string; request: number }

type CommentaireFocusContextValue = {
  focus: CommentaireFocus | null
  focusCommentaire: (commentaireId: string) => void
  clearFocus: () => void
}

const CommentaireFocusContext = createContext<CommentaireFocusContextValue | null>(null)

// La synthèse renvoie vers un commentaire de l'historique : l'historique l'ouvre, fait
// défiler la page jusqu'à lui et l'entoure, le temps qu'on le lise.
export function CommentaireFocusProvider({ children }: { children: ReactNode }) {
  const [focus, setFocus] = useState<CommentaireFocus | null>(null)
  const value = useMemo(
    () => ({
      focus,
      focusCommentaire: (commentaireId: string) =>
        setFocus((previous) => ({ commentaireId, request: (previous?.request ?? 0) + 1 })),
      clearFocus: () => setFocus(null),
    }),
    [focus],
  )
  return (
    <CommentaireFocusContext.Provider value={value}>{children}</CommentaireFocusContext.Provider>
  )
}

const useCommentaireFocusContext = (): CommentaireFocusContextValue => {
  const value = useContext(CommentaireFocusContext)
  if (!value) {
    throw new Error(
      'useCommentaireFocus: aucun CommentaireFocusProvider trouvé dans la hiérarchie.',
    )
  }
  return value
}

/** Pour un lien : montre ce commentaire dans l'historique. */
export const useFocusCommentaire = (): ((commentaireId: string) => void) =>
  useCommentaireFocusContext().focusCommentaire

/** Pour l'historique : le commentaire à montrer, et de quoi retirer son contour. */
export const useCommentaireFocus = (): Pick<
  CommentaireFocusContextValue,
  'focus' | 'clearFocus'
> => {
  const { focus, clearFocus } = useCommentaireFocusContext()
  return { focus, clearFocus }
}
