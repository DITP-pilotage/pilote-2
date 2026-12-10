import { type DeclarationAxeIndicateurApiModel } from '@pilote/kpilote-shared/indicateur'
import { useMemo } from 'react'

import { TableauValeurs } from '@/components/indicateurs/tableau-valeurs/TableauValeurs'
import { type IndividusTree } from '@/lib/axes/individusTree'
import { useAxesWithModalites } from '@/queries/axes'

// Attend les modalités des axes : le tableau part ensuite d'axes complets.
export function TableauValeursContent({
  indicateurId,
  individuId,
  referentielIds,
  declarations,
  individusTree,
  nomOfIndividu,
  onIndividuChange,
}: {
  indicateurId: string
  individuId: string
  referentielIds: ReadonlyArray<string>
  declarations: ReadonlyArray<DeclarationAxeIndicateurApiModel>
  individusTree: IndividusTree
  nomOfIndividu: (individuId: string) => string
  onIndividuChange: (next: { individu: string; referentiel: string }) => void
}) {
  const axesWithModalites = useAxesWithModalites(declarations)
  const axesDeclares = useMemo(
    () =>
      axesWithModalites.map((axe, index) => ({
        ...axe,
        fonction: declarations[index]?.fonction ?? 'SUM',
      })),
    [axesWithModalites, declarations],
  )
  return (
    <TableauValeurs
      axesDeclares={axesDeclares}
      indicateurId={indicateurId}
      individuId={individuId}
      referentielIds={referentielIds}
      individusTree={individusTree}
      nomOfIndividu={nomOfIndividu}
      onIndividuChange={onIndividuChange}
    />
  )
}
