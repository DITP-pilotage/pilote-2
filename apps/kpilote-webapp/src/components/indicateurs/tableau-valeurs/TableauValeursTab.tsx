import { type DeclarationAxeIndicateurApiModel } from '@pilote/kpilote-shared/indicateur'

import { TableauValeursContent } from '@/components/indicateurs/tableau-valeurs/TableauValeursContent'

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
  return (
    <div className="flex h-[calc(100dvh-16rem)] min-h-[32rem] flex-col overflow-hidden rounded-lg border border-border bg-surface">
      <TableauValeursContent
        indicateurId={indicateurId}
        individuId={individuId}
        referentielIds={referentielIds}
        declarations={declarations}
        onIndividuChange={onIndividuChange}
      />
    </div>
  )
}
