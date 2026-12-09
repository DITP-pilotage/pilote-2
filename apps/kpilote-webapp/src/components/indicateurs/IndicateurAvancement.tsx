import { type SensSouhaite, type UniteIndicateurApiModel } from '@pilote/kpilote-shared/indicateur'
import { useSuspenseQueries } from '@tanstack/react-query'

import { IndicateurCardConfiance } from '@/components/indicateurs/IndicateurCardConfiance'
import { IndicateurCardIndividu } from '@/components/indicateurs/IndicateurCardIndividu'
import { IndicateurCible } from '@/components/indicateurs/IndicateurCible'
import { IndicateurValeur } from '@/components/indicateurs/IndicateurValeur'
import { IndicateurVariation } from '@/components/indicateurs/IndicateurVariation'
import { formatMonthYearNumericFr, formatNumberFr } from '@/lib/format'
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
      <span className="mt-1.5 h-4 w-40 rounded-sm bg-border" />
      <span className="mt-auto flex flex-col gap-2 pt-3.5">
        <span className="h-4 w-full rounded-sm bg-border" />
        <span className="h-1 w-full rounded-xs bg-border" />
        <span className="h-4 w-36 rounded-sm bg-border" />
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
  const variation = latestValeur?.variation ?? null
  const precedente = latestValeur?.precedente ?? null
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
      {variation !== null && (
        <p className="mt-0.5 text-ui text-text-muted">
          <IndicateurVariation variation={variation} unite={unite} sensSouhaite={sensSouhaite} />
        </p>
      )}
      {precedente && (
        <p className="mt-0.5 text-xs text-text-subtle">
          Valeur précédente : {formatNumberFr(precedente.valeur, unite)} (
          {formatMonthYearNumericFr(precedente.date)})
        </p>
      )}
      <div className="mt-auto pt-3.5">
        <IndicateurCible cible={latestTaux} cibleAttendue={cibleAttendue} unite={unite} compact />
        <IndicateurCardConfiance dernierNiveau={latestNiveau} />
      </div>
    </div>
  )
}
