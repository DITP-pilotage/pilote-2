import { useSuspenseQueries } from '@tanstack/react-query'

import { findIndividuInStacks, type ReferentielGroup } from '@/lib/individus/hierarchy'
import { derniereValeurQueryOptions } from '@/queries/dernieresValeurs'
import { dernierNiveauConfianceQueryOptions } from '@/queries/derniersNiveauxConfiance'
import { latestTauxProgressionQueryOptions } from '@/queries/tauxProgression'

// Individu sur lequel la carte est lue, nommé par son stack (« Territoire : France ») :
// celui des données affichées, sinon celui que la sélection désigne. Sans individu connu,
// la ligne disparaît : un tiret seul ne dit rien.
export function IndicateurCardIndividu({
  indicateurId,
  individus,
  groups,
  selectedIndividuId,
}: {
  indicateurId: string
  individus: ReadonlyArray<string> | undefined
  groups: ReadonlyArray<ReferentielGroup>
  // Individu sur lequel la carte est lue (sélection ou racine), connu même sans valeur.
  selectedIndividuId: string | undefined
}) {
  const [{ data: latestValeur }, { data: latestTaux }, { data: latestNiveau }] = useSuspenseQueries(
    {
      queries: [
        derniereValeurQueryOptions({ individus, indicateurId }),
        latestTauxProgressionQueryOptions({ individus, indicateurId }),
        dernierNiveauConfianceQueryOptions({ individus, indicateurId }),
      ],
    },
  )
  const individuId =
    latestValeur?.individu ?? latestTaux?.individu ?? latestNiveau?.individu ?? selectedIndividuId
  const individu = individuId ? findIndividuInStacks({ groups, individuId }) : null
  if (!individu) return null
  return (
    <>
      {individu.stackNom} : {individu.individuNom}
    </>
  )
}
