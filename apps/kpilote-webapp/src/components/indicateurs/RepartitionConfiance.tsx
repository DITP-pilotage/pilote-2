import { useState } from 'react'

import { CategorieConfiancePill } from '@/components/indicateurs/CategorieConfiancePill'
import { EnTeteTri, RepartitionListe } from '@/components/indicateurs/RepartitionListe'
import { useSelectIndividu } from '@/components/indicateurs/useSelectIndividu'
import {
  type ConfianceTri,
  type IndividuCategorie,
  sortIndividusCategories,
} from '@/components/widgets/carteConfiance'

// Même rendu que la répartition des valeurs, sans valeur ni date : la liste
// sert à repérer les individus qui demandent de l'attention.
export function RepartitionConfiance({
  referentielId,
  individuId,
  individusCategories,
}: {
  referentielId: string
  /** Individu affiché sur la fiche : sa ligne est mise en évidence. */
  individuId: string
  individusCategories: ReadonlyArray<IndividuCategorie>
}) {
  const [tri, setTri] = useState<ConfianceTri>('niveau')
  const selectIndividu = useSelectIndividu({ referentielId, source: 'list' })

  return (
    <RepartitionListe
      titre="Répartition par individu"
      emptyTitle="Aucun individu dans ce référentiel."
      individuId={individuId}
      onSelect={selectIndividu}
      enTetes={
        <>
          <EnTeteTri
            actif={tri === 'nom'}
            sens={tri === 'nom' ? 'asc' : null}
            onClick={() => setTri('nom')}
          >
            Individu
          </EnTeteTri>
          <EnTeteTri actif={tri === 'niveau'} sens={null} onClick={() => setTri('niveau')}>
            Niveau de confiance
          </EnTeteTri>
        </>
      }
      lignes={sortIndividusCategories({ individusCategories, tri }).map(
        ({ individu, categorie }) => ({
          individuId: individu.id,
          nom: individu.nom,
          detail: <CategorieConfiancePill categorie={categorie} />,
        }),
      )}
    />
  )
}
