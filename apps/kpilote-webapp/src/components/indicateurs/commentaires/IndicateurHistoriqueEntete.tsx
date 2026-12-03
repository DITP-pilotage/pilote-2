import { useSuspenseQuery } from '@tanstack/react-query'

import { IndicateurCommentairesActions } from '@/components/indicateurs/commentaires/IndicateurCommentairesActions'
import { referentielIndividusQueryOptions } from '@/queries/referentiels'
import { Heading, Text } from '@pilote/kpilote-ui/Typography'

// Les listes en dessous ne portent que l'individu sélectionné : l'en-tête le rappelle.
export function IndicateurHistoriqueEntete({
  referentielId,
  individuId,
}: {
  referentielId: string
  individuId: string
}) {
  const { data: individus } = useSuspenseQuery(referentielIndividusQueryOptions(referentielId))
  const individu = individus.find((candidat) => candidat.id === individuId)

  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="space-y-2">
        <Heading as="h2" size="lg">
          {individu ? `Historique pour ${individu.nom}` : 'Historique'}
        </Heading>
        <Text tone="muted">Niveaux de confiance et commentaires publiés sur cet individu.</Text>
      </div>
      <IndicateurCommentairesActions />
    </div>
  )
}
