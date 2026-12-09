import { type SensSouhaite, type UniteIndicateurApiModel } from '@pilote/kpilote-shared/indicateur'
import { useSuspenseQueries } from '@tanstack/react-query'
import { Suspense } from 'react'

import { IndicateurCible } from '@/components/indicateurs/IndicateurCible'
import { IndicateurEvolution } from '@/components/indicateurs/IndicateurEvolution'
import { IndicateurSyntheseConfiance } from '@/components/indicateurs/IndicateurSyntheseConfiance'
import { IndicateurValeur } from '@/components/indicateurs/IndicateurValeur'
import { MedianeView } from '@/components/indicateurs/MedianeView'
import { SyntheseLabel } from '@/components/indicateurs/SyntheseLabel'
import {
  indicateurSyntheseIndividuQueryOptions,
  indicateurValeursQueryOptions,
} from '@/queries/indicateurs'
import { latestTauxProgressionQueryOptions } from '@/queries/tauxProgression'

type DatedValue = { date: string; valeur: number }

// Série mensuelle triée du plus récent au plus ancien : [0] = dernière valeur,
// [1] = valeur précédente. La « valeur précédente » du ticket est dérivée ici,
// sans appel API dédié (la série est déjà en cache).
const sortByDateDesc = (items: ReadonlyArray<DatedValue>): DatedValue[] =>
  [...items].sort((a, b) => b.date.localeCompare(a.date))

type IndicateurSynthesePanelProps = {
  indicateurId: string
  referentielId: string
  individuId: string
  unite: UniteIndicateurApiModel | null
  sensSouhaite: SensSouhaite
  cibleAttendue: boolean
  referentielNom: string | null
  modalites: ReadonlyArray<string>
  legend: string | null
}

// Synthèse de la fiche. À gauche, le chiffré : un seul chiffre en grand (la valeur
// d'avancement), puis de haut en bas son évolution, la cible et la place de l'individu
// parmi ses pairs. À droite, le qualitatif : le dernier niveau de confiance publié.
export function IndicateurSynthesePanel({
  indicateurId,
  referentielId,
  individuId,
  unite,
  sensSouhaite,
  cibleAttendue,
  referentielNom,
  modalites,
  legend,
}: IndicateurSynthesePanelProps) {
  const [{ data: synthese }, { data: valeurs }, { data: latestTaux }] = useSuspenseQueries({
    queries: [
      indicateurSyntheseIndividuQueryOptions(indicateurId, individuId, modalites),
      indicateurValeursQueryOptions(indicateurId, individuId, modalites),
      // La même lecture que la carte : elle rend la cible même sans valeur.
      latestTauxProgressionQueryOptions({ individus: [individuId], indicateurId }),
    ],
  })

  const series = sortByDateDesc(valeurs.items)
  const latest = series[0] ?? null
  const previous = series[1] ?? null

  const variation = synthese.items[0]?.variation ?? null
  // Le bloc « Évolution » n'existe que s'il a quelque chose à dire.
  const hasEvolution = variation !== null || previous !== null
  const showEvolution = latest !== null && hasEvolution

  // Le taux et l'objectif portent sur « Tous » (objectif de l'individu) : pour une
  // modalité, pas de bloc « Cible », qui montrerait l'objectif de « Tous ».
  const showCible = modalites.length === 0

  return (
    <section className="grid rounded-lg border border-border bg-surface lg:grid-cols-2">
      <div className="space-y-4.5 px-6 py-5">
        <div className="flex flex-wrap items-start justify-between gap-x-8 gap-y-3">
          <div>
            <SyntheseLabel details={[legend]}>Valeur d&apos;avancement</SyntheseLabel>
            <IndicateurValeur valeur={latest} unite={unite} size="lg" className="mt-1.5" />
          </div>
          {showEvolution && (
            <IndicateurEvolution
              variation={variation}
              previous={previous}
              unite={unite}
              sensSouhaite={sensSouhaite}
            />
          )}
        </div>

        {showCible && (
          <IndicateurCible cible={latestTaux} cibleAttendue={cibleAttendue} unite={unite} />
        )}

        <MedianeView
          indicateurId={indicateurId}
          referentielId={referentielId}
          individuId={individuId}
          modalites={modalites}
          details={[referentielNom, legend, unite?.abbreviation ?? null]}
        />
      </div>

      {/* Le niveau de confiance se charge à part : changer d'individu ne fait pas
          clignoter la partie chiffrée. */}
      <div className="border-t border-border px-6 py-5 lg:border-l lg:border-t-0">
        <Suspense fallback={null}>
          <IndicateurSyntheseConfiance />
        </Suspense>
      </div>
    </section>
  )
}
