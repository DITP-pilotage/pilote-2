import { type CommentaireApiModel } from '@pilote/kpilote-shared/commentaire'
import { useSuspenseQuery } from '@tanstack/react-query'
import { createContext, type ReactNode, useContext, useState } from 'react'

import { ModaleNiveauConfiance } from '@/components/indicateurs/commentaires/ModaleNiveauConfiance'
import { referentielIndividusQueryOptions } from '@/queries/referentiels'

/** Ouvre la modale sur un niveau de confiance : brouillon repris ou publié à modifier, null pour en créer un. */
type OpenNiveauConfianceModal = (commentaire: CommentaireApiModel | null) => void

const OpenNiveauConfianceModalContext = createContext<OpenNiveauConfianceModal | null>(null)

// La synthèse et l'historique ouvrent la même modale : son état vit au-dessus des deux,
// et elle n'existe qu'une fois sur la fiche.
export function NiveauConfianceModalProvider({
  referentielId,
  individuId,
  children,
}: {
  referentielId: string
  individuId: string
  children: ReactNode
}) {
  const { data: individus } = useSuspenseQuery(referentielIndividusQueryOptions(referentielId))
  // La modale est rattachée à l'individu pour lequel elle a été ouverte : sur un autre
  // individu (retour arrière du navigateur), elle ne s'affiche plus et n'écrit donc pas
  // sur le mauvais. Sans clé sur le provider : la fiche reste montée d'un individu à
  // l'autre.
  const [opened, setOpened] = useState<{
    commentaire: CommentaireApiModel | null
    individuId: string
  } | null>(null)
  const current = opened?.individuId === individuId ? opened : null
  const individuNom = individus.find((candidate) => candidate.id === individuId)?.nom ?? ''

  return (
    <OpenNiveauConfianceModalContext.Provider
      value={(commentaire) => setOpened({ commentaire, individuId })}
    >
      {children}
      {/* La clé remonte la modale sur une autre cible : son formulaire repart à neuf. */}
      {current ? (
        <ModaleNiveauConfiance
          key={current.commentaire?.id ?? 'nouveau'}
          commentaire={current.commentaire}
          individuNom={individuNom}
          onClose={() => setOpened(null)}
        />
      ) : null}
    </OpenNiveauConfianceModalContext.Provider>
  )
}

export function useOpenNiveauConfianceModal(): OpenNiveauConfianceModal {
  const open = useContext(OpenNiveauConfianceModalContext)
  if (!open) {
    throw new Error(
      'useOpenNiveauConfianceModal: aucun NiveauConfianceModalProvider trouvé dans la hiérarchie.',
    )
  }
  return open
}
