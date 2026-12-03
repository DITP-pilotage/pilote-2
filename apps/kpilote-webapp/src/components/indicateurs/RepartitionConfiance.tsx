import { useState } from 'react'

import { CategorieConfiancePill } from '@/components/indicateurs/CategorieConfiancePill'
import { EnTeteTri, RepartitionListe } from '@/components/indicateurs/RepartitionListe'
import { useSelectIndividu } from '@/components/indicateurs/useSelectIndividu'
import {
  type ConfianceTri,
  type IndividuCategorie,
  sortIndividusCategories,
} from '@/components/widgets/carteConfiance'

// Même cadre que la répartition des valeurs (en-tête de colonnes, marqueur de la ligne
// sélectionnée), sans valeur ni date : la liste sert à repérer les individus qui
// demandent de l'attention.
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
      colonnes="grid-cols-[minmax(0,1fr)_auto]"
      emptyTitle="Aucun individu dans ce référentiel."
      individuId={individuId}
      onSelect={selectIndividu}
      enTetes={
        <>
          <EnTeteTri
            actif={tri === 'nom'}
            sens={tri === 'nom' ? 'asc' : null}
            onClick={() => setTri('nom')}
            className="justify-self-start"
          >
            Individu
          </EnTeteTri>
          <EnTeteTri
            actif={tri === 'niveau'}
            sens={null}
            onClick={() => setTri('niveau')}
            className="justify-self-end"
          >
            Niveau de confiance
          </EnTeteTri>
        </>
      }
      lignes={sortIndividusCategories({ individusCategories, tri }).map(
        ({ individu, categorie }) => ({
          individuId: individu.id,
          nom: individu.nom,
          detail: (
            <span className="justify-self-end">
              <CategorieConfiancePill categorie={categorie} />
            </span>
          ),
        }),
      )}
    />
  )
}
