import { type CommentaireApiModel } from '@pilote/kpilote-shared/commentaire'
import { useSuspenseQuery } from '@tanstack/react-query'
import { createContext, type ReactNode, useContext, useState } from 'react'

import { type TypeBrouillon } from '@/components/indicateurs/commentaires/BandeauBrouillon'
import { ModaleCommentaire } from '@/components/indicateurs/commentaires/ModaleCommentaire'
import { ModaleNiveauConfiance } from '@/components/indicateurs/commentaires/ModaleNiveauConfiance'
import { referentielIndividusQueryOptions } from '@/queries/referentiels'

// La modale ouverte : un niveau de confiance ou un commentaire, nouveau (null),
// brouillon repris ou publié à modifier.
export type ModaleEcriture = { kind: TypeBrouillon; commentaire: CommentaireApiModel | null }

const OuvrirModaleEcritureContext = createContext<((modale: ModaleEcriture) => void) | null>(null)

// La synthèse et l'historique ouvrent les mêmes modales d'écriture : leur état vit
// au-dessus des deux, et chaque modale n'existe qu'une fois sur la fiche.
export function ModalesEcritureProvider({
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
  // individu, elle ne s'affiche plus. La synthèse reste ainsi montée d'un individu à
  // l'autre, sans clé qui la remonterait.
  const [ouverte, setOuverte] = useState<{ modale: ModaleEcriture; individuId: string } | null>(
    null,
  )
  const modale = ouverte?.individuId === individuId ? ouverte.modale : null
  const individuNom = individus.find((candidate) => candidate.id === individuId)?.nom ?? ''
  const fermer = () => setOuverte(null)

  return (
    <OuvrirModaleEcritureContext.Provider
      value={(nouvelle) => setOuverte({ modale: nouvelle, individuId })}
    >
      {children}
      {/* La clé remonte la modale sur une autre cible : son formulaire repart à neuf. */}
      {modale?.kind === 'niveau' ? (
        <ModaleNiveauConfiance
          key={modale.commentaire?.id ?? 'nouveau'}
          commentaire={modale.commentaire}
          individuNom={individuNom}
          onClose={fermer}
        />
      ) : null}
      {modale?.kind === 'commentaire' ? (
        <ModaleCommentaire
          key={modale.commentaire?.id ?? 'nouveau'}
          commentaire={modale.commentaire}
          individuNom={individuNom}
          onClose={fermer}
        />
      ) : null}
    </OuvrirModaleEcritureContext.Provider>
  )
}

export function useOuvrirModaleEcriture(): (modale: ModaleEcriture) => void {
  const ouvrir = useContext(OuvrirModaleEcritureContext)
  if (!ouvrir) {
    throw new Error(
      'useOuvrirModaleEcriture: aucun ModalesEcritureProvider trouvé dans la hiérarchie.',
    )
  }
  return ouvrir
}
