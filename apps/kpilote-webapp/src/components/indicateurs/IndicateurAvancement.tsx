import { type SensSouhaite, type UniteIndicateurApiModel } from '@pilote/kpilote-shared/indicateur'
import { useSuspenseQueries } from '@tanstack/react-query'

import { IndicateurCardConfiance } from '@/components/indicateurs/IndicateurCardConfiance'
import { IndicateurCardEvolution } from '@/components/indicateurs/IndicateurCardEvolution'
import { IndicateurCardIndividu } from '@/components/indicateurs/IndicateurCardIndividu'
import { IndicateurCible } from '@/components/indicateurs/IndicateurCible'
import { IndicateurValeur } from '@/components/indicateurs/IndicateurValeur'
import { type ReferentielGroup } from '@/lib/individus/hierarchy'
import { derniereValeurQueryOptions } from '@/queries/dernieresValeurs'
import { dernierNiveauConfianceQueryOptions } from '@/queries/derniersNiveauxConfiance'
import { latestTauxProgressionQueryOptions } from '@/queries/tauxProgression'

export function IndicateurAvancementSkeleton() {
  return (
    <span
      className="flex flex-1 animate-pulse flex-col"
      role="status"
      aria-label="Chargement de la valeur d'avancement"
    >
      <span className="mt-1 h-4 w-32 rounded-sm bg-border" />
      <span className="mt-3 h-7.5 w-28 rounded-sm bg-border" />
      <span className="mt-3 h-4 w-20 rounded-sm bg-border" />
      <span className="mt-1 h-4 w-40 rounded-sm bg-border" />
      <span className="mt-auto flex flex-col gap-2 pt-3.5">
        <span className="h-4 w-full rounded-sm bg-border" />
        <span className="h-1 w-full rounded-xs bg-border" />
        <span className="h-4 w-36 self-end rounded-sm bg-border" />
      </span>
      <span className="mt-2.5 border-t border-border-subtle pt-2.5">
        <span className="block h-6 w-full rounded-sm bg-border" />
      </span>
    </span>
  )
}

// Corps de la carte d'un indicateur : les briques de la synthèse de la fiche en version
// compacte (valeur, écart, cible, niveau de confiance). Le pied est poussé en bas de la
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
      <IndicateurValeur valeur={latestValeur} unite={unite} size="md" className="mt-3" />
      <IndicateurCardEvolution
        variation={latestValeur?.variation ?? null}
        precedente={latestValeur?.precedente ?? null}
        unite={unite}
        sensSouhaite={sensSouhaite}
      />
      <div className="mt-auto pt-3.5">
        <IndicateurCible cible={latestTaux} cibleAttendue={cibleAttendue} unite={unite} compact />
        <IndicateurCardConfiance dernierNiveau={latestNiveau} />
      </div>
    </div>
  )
}
