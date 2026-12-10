import { type DeclarationAxeIndicateurApiModel } from '@pilote/kpilote-shared/indicateur'
import { type IndividuApiModel } from '@pilote/kpilote-shared/individu'
import { useQueries, type UseQueryResult } from '@tanstack/react-query'
import { useMemo } from 'react'

import { TableauValeursContent } from '@/components/indicateurs/tableau-valeurs/TableauValeursContent'
import { buildNomOfIndividu } from '@/lib/axes/explicationCellule'
import { buildIndividusTree, resolveIndividusTree } from '@/lib/axes/individusTree'
import { referentielIndividusQueryOptions } from '@/queries/referentiels'

// Hors du composant : une fonction stable laisse useQueries mémoriser le résultat.
const individusOf = (results: ReadonlyArray<UseQueryResult<ReadonlyArray<IndividuApiModel>>>) =>
  results.flatMap((result) => result.data ?? [])

// Les valeurs d'un indicateur, en tableau croisé ou en lignes, en lecture seule. L'onglet n'a
// pas la barre de sélecteurs de la page : individus, périodes et axes se placent en lignes, en
// colonnes, ou se fixent dans la barre du tableau.
export function TableauValeursTab({
  indicateurId,
  individuId,
  referentielIds,
  declarations,
  onIndividuChange,
}: {
  indicateurId: string
  individuId: string
  // Tous les référentiels de l'indicateur : leurs individus forment la hiérarchie du tableau.
  referentielIds: ReadonlyArray<string>
  declarations: ReadonlyArray<DeclarationAxeIndicateurApiModel>
  onIndividuChange: (next: { individu: string; referentiel: string }) => void
}) {
  const individus = useQueries({
    queries: referentielIds.map(referentielIndividusQueryOptions),
    combine: individusOf,
  })
  const nomOfIndividu = useMemo(() => buildNomOfIndividu(individus), [individus])
  const individuNom = nomOfIndividu(individuId)
  const individusTree = useMemo(
    () =>
      resolveIndividusTree({
        tree: buildIndividusTree(individus),
        individu: { id: individuId, nom: individuNom },
      }),
    [individus, individuId, individuNom],
  )
  return (
    <div className="flex h-[calc(100dvh-16rem)] min-h-[32rem] flex-col overflow-hidden rounded-lg border border-border bg-surface">
      <TableauValeursContent
        indicateurId={indicateurId}
        individuId={individuId}
        referentielIds={referentielIds}
        declarations={declarations}
        individusTree={individusTree}
        nomOfIndividu={nomOfIndividu}
        onIndividuChange={onIndividuChange}
      />
    </div>
  )
}
