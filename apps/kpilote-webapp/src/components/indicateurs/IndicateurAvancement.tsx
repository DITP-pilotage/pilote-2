import { type SensSouhaite, type UniteIndicateurApiModel } from '@pilote/kpilote-shared/indicateur'
import { CardSectionStack } from '@pilote/kpilote-ui/CardSectionStack'
import { useSuspenseQueries } from '@tanstack/react-query'

import { IndicateurCardConfiance } from '@/components/indicateurs/IndicateurCardConfiance'
import { IndicateurCardIndividu } from '@/components/indicateurs/IndicateurCardIndividu'
import { IndicateurCible } from '@/components/indicateurs/IndicateurCible'
import { IndicateurEvolution } from '@/components/indicateurs/IndicateurEvolution'
import { IndicateurValeur } from '@/components/indicateurs/IndicateurValeur'
import { type ReferentielGroup } from '@/lib/individus/hierarchy'
import { derniereValeurQueryOptions } from '@/queries/dernieresValeurs'
import { dernierNiveauConfianceQueryOptions } from '@/queries/derniersNiveauxConfiance'
import { latestTauxProgressionQueryOptions } from '@/queries/tauxProgression'

export function IndicateurAvancementSkeleton() {
  return (
    <div
      className="flex flex-1 animate-pulse flex-col"
      role="status"
      aria-label="Chargement de la valeur d'avancement"
    >
      <div className="mt-1 h-4 w-32 rounded-sm bg-border" />
      <CardSectionStack className="mt-4 flex-1">
        <div className="h-7.5 w-28 rounded-sm bg-border" />
        <div className="h-15 w-40 rounded-sm bg-border" />
        <CardSectionStack className="mt-auto">
          <div className="h-12 w-full rounded-sm bg-border" />
          <div className="border-t border-border-subtle pt-4">
            <div className="h-11.5 w-36 rounded-sm bg-border" />
          </div>
        </CardSectionStack>
      </CardSectionStack>
    </div>
  )
}

// Corps de la carte d'un indicateur : les briques de la synthèse de la fiche en version
// compacte (valeur, évolution, cible, niveau de confiance). Le pied est poussé en bas de la
// carte : cible et confiance s'alignent d'une carte à l'autre, avec ou sans valeur.
export function IndicateurAvancement({
  indicateurId,
  individus,
  unite,
  sensSouhaite,
  cibleAttendue,
  groups,
  selectedIndividuId,
}: {
  indicateurId: string
  individus: ReadonlyArray<string> | undefined
  unite: UniteIndicateurApiModel | null
  sensSouhaite: SensSouhaite
  cibleAttendue: boolean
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
  return (
    <div className="flex flex-1 flex-col">
      <IndicateurCardIndividu
        groups={groups}
        individuId={
          latestValeur?.individu ??
          latestTaux?.individu ??
          latestNiveau?.individu ??
          selectedIndividuId
        }
      />
      <CardSectionStack className="mt-4 flex-1">
        <IndicateurValeur valeur={latestValeur} unite={unite} size="md" />
        <IndicateurEvolution
          variation={latestValeur?.variation ?? null}
          previous={latestValeur?.precedente ?? null}
          unite={unite}
          sensSouhaite={sensSouhaite}
        />
        <CardSectionStack className="mt-auto">
          <IndicateurCible cible={latestTaux} cibleAttendue={cibleAttendue} unite={unite} compact />
          <IndicateurCardConfiance dernierNiveau={latestNiveau} />
        </CardSectionStack>
      </CardSectionStack>
    </div>
  )
}
