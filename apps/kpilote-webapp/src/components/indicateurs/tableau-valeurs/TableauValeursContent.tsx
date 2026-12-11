import { type DeclarationAxeIndicateurApiModel } from '@pilote/kpilote-shared/indicateur'
import { type IndividuApiModel } from '@pilote/kpilote-shared/individu'
import { useSuspenseQueries, type UseSuspenseQueryResult } from '@tanstack/react-query'
import { useMemo } from 'react'

import { TableauValeurs } from '@/components/indicateurs/tableau-valeurs/TableauValeurs'
import { buildNomOfIndividu } from '@/lib/axes/explicationCellule'
import { buildIndividusTree, resolveIndividusTree } from '@/lib/axes/individusTree'
import { useAxesWithModalites } from '@/queries/axes'
import { referentielIndividusQueryOptions } from '@/queries/referentiels'

// Hors du composant : une fonction stable laisse useSuspenseQueries mémoriser le résultat.
const individusOf = (
  results: ReadonlyArray<UseSuspenseQueryResult<ReadonlyArray<IndividuApiModel>>>,
) => results.flatMap((result) => result.data)

// Attend les modalités des axes et les individus de tous les référentiels : le tableau part
// ensuite d'axes complets et d'une hiérarchie entière, jamais d'un arbre à moitié chargé.
export function TableauValeursContent({
  indicateurId,
  individuId,
  referentielIds,
  declarations,
  onIndividuChange,
}: {
  indicateurId: string
  individuId: string
  referentielIds: ReadonlyArray<string>
  declarations: ReadonlyArray<DeclarationAxeIndicateurApiModel>
  onIndividuChange: (next: { individu: string; referentiel: string }) => void
}) {
  const axesWithModalites = useAxesWithModalites(declarations)
  const declaredAxes = useMemo(
    () =>
      axesWithModalites.map((axe, index) => ({
        ...axe,
        fonction: declarations[index]?.fonction ?? 'SUM',
      })),
    [axesWithModalites, declarations],
  )
  const individus = useSuspenseQueries({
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
    <TableauValeurs
      // Les modalités fixées et les arbres repliés sont ceux de ces axes : si l'indicateur en
      // change, le tableau repart de zéro.
      key={declaredAxes.map((axe) => axe.id).join('|')}
      declaredAxes={declaredAxes}
      indicateurId={indicateurId}
      individuId={individuId}
      referentielIds={referentielIds}
      individusTree={individusTree}
      nomOfIndividu={nomOfIndividu}
      onIndividuChange={onIndividuChange}
    />
  )
}
