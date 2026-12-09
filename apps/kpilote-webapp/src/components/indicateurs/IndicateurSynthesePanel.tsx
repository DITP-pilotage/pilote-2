import { type SensSouhaite, type UniteIndicateurApiModel } from '@pilote/kpilote-shared/indicateur'
import { useSuspenseQueries } from '@tanstack/react-query'

import { IndicateurCible } from '@/components/indicateurs/IndicateurCible'
import { IndicateurEvolution } from '@/components/indicateurs/IndicateurEvolution'
import { IndicateurValeur } from '@/components/indicateurs/IndicateurValeur'
import { MedianeView } from '@/components/indicateurs/MedianeView'
import { SyntheseLabel } from '@/components/indicateurs/SyntheseLabel'
import {
  indicateurSyntheseIndividuQueryOptions,
  indicateurTauxProgressionQueryOptions,
  indicateurValeursQueryOptions,
} from '@/queries/indicateurs'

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
  referentielNom: string | null
  modalites: ReadonlyArray<string>
  legend: string | null
}

// Synthèse de la fiche : un seul chiffre en grand (la valeur d'avancement), les autres
// en noir et à la taille du texte. De haut en bas : la valeur et son évolution, la
// cible, puis la place de l'individu parmi ses pairs.
export function IndicateurSynthesePanel({
  indicateurId,
  referentielId,
  individuId,
  unite,
  sensSouhaite,
  referentielNom,
  modalites,
  legend,
}: IndicateurSynthesePanelProps) {
  const [{ data: synthese }, { data: valeurs }, { data: tauxProgression }] = useSuspenseQueries({
    queries: [
      indicateurSyntheseIndividuQueryOptions(indicateurId, individuId, modalites),
      indicateurValeursQueryOptions(indicateurId, individuId, modalites),
      indicateurTauxProgressionQueryOptions(indicateurId, individuId),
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
  const cible = tauxProgression.items.at(-1) ?? null

  return (
    <section className="space-y-4.5 rounded-lg border border-border bg-surface px-6 py-5">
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

      {showCible && <IndicateurCible cible={cible} unite={unite} />}

      <MedianeView
        indicateurId={indicateurId}
        referentielId={referentielId}
        individuId={individuId}
        modalites={modalites}
        details={[referentielNom, legend, unite?.abbreviation ?? null]}
      />
    </section>
  )
}
