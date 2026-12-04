import { type SensSouhaite, type UniteIndicateurApiModel } from '@pilote/kpilote-shared/indicateur'
import { interpretDifference, interpretExtremes } from '@pilote/kpilote-shared/interpretation'
import { useSuspenseQueries } from '@tanstack/react-query'
import { type ReactNode } from 'react'

import { IndicateurCible } from '@/components/indicateurs/IndicateurCible'
import { IndicateurValeur } from '@/components/indicateurs/IndicateurValeur'
import { IndicateurVariation } from '@/components/indicateurs/IndicateurVariation'
import {
  displayedDifferenceSign,
  formatDifferenceFr,
  formatMonthYearNumericFr,
  formatNumberFr,
  INTERPRETATION_LABEL_FR,
} from '@/lib/format'
import { TEXT_CLASS_BY_INTERPRETATION } from '@/lib/variation'
import {
  indicateurSyntheseIndividuQueryOptions,
  indicateurTauxProgressionQueryOptions,
  indicateurValeursQueryOptions,
  indicateurValeursRemarquablesQueryOptions,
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
// en noir et à la taille du texte. La couleur ne porte que les deux écarts, et le mot
// « favorable » ou « défavorable » reste écrit à côté.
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
  const [{ data: remarquables }, { data: synthese }, { data: valeurs }, { data: tauxProgression }] =
    useSuspenseQueries({
      queries: [
        indicateurValeursRemarquablesQueryOptions(indicateurId, referentielId, modalites),
        indicateurSyntheseIndividuQueryOptions(indicateurId, individuId, modalites),
        indicateurValeursQueryOptions(indicateurId, individuId, modalites),
        indicateurTauxProgressionQueryOptions(indicateurId, individuId),
      ],
    })

  const series = sortByDateDesc(valeurs.items)
  const latest = series[0] ?? null
  const previous = series[1]

  const variation = synthese.items[0]?.variation ?? null
  const ecartMediane = synthese.items[0]?.ecartMediane ?? null
  // La ligne sous la valeur n'existe que si elle a quelque chose à dire.
  const hasTrajectoire = variation !== null || previous !== undefined
  const stats = remarquables.items[0] ?? { min: null, max: null, mediane: null }

  // Le taux et l'objectif portent sur « Tous » (objectif de l'individu) : pour une
  // modalité, pas de bloc « Cible », qui montrerait l'objectif de « Tous ».
  const showCible = modalites.length === 0
  const cible = tauxProgression.items.at(-1) ?? null

  const extremes = interpretExtremes({
    sensSouhaite,
    // Comparés tels qu'affichés : deux « 10 » ne sont pas l'un la meilleure valeur, l'autre non.
    sameValue:
      stats.min !== null &&
      stats.max !== null &&
      formatNumberFr(stats.min) === formatNumberFr(stats.max),
  })

  return (
    <section className="grid rounded-lg border border-border bg-surface sm:grid-cols-2">
      {/* Gauche : la valeur, sa trajectoire, puis la cible */}
      <div className="px-6 py-5">
        <SyntheseLabel details={[legend]}>Valeur d&apos;avancement</SyntheseLabel>
        <IndicateurValeur valeur={latest} unite={unite} size="lg" className="mt-1.5" />
        {latest && hasTrajectoire && (
          <p className="mt-1.5 text-[13px] text-text-muted">
            {variation !== null && (
              <IndicateurVariation
                variation={variation}
                unite={unite}
                sensSouhaite={sensSouhaite}
              />
            )}
            {variation !== null && previous ? '. ' : null}
            {previous && (
              <>
                Valeur précédente : {formatNumberFr(previous.valeur, unite)} (
                {formatMonthYearNumericFr(previous.date)})
              </>
            )}
          </p>
        )}

        {showCible && (
          <div className="mt-[18px] border-t border-border-subtle pt-3.5">
            <IndicateurCible cible={cible} unite={unite} />
          </div>
        )}
      </div>

      {/* Droite : données de comparaison */}
      <div className="border-t border-border px-6 py-5 sm:border-l sm:border-t-0">
        <SyntheseLabel details={[referentielNom, legend]}>Données de comparaison</SyntheseLabel>
        <ul className="mt-2 divide-y divide-border-subtle">
          <ComparisonRow
            label="Valeur maximale observée"
            value={stats.max}
            unite={unite}
            note={extremes.max === 'favorable' ? 'meilleure valeur' : null}
          />
          <ComparisonRow label="Valeur médiane observée" value={stats.mediane} unite={unite} />
          <ComparisonRow
            label="Valeur minimale observée"
            value={stats.min}
            unite={unite}
            note={extremes.min === 'favorable' ? 'meilleure valeur' : null}
          />
          {ecartMediane !== null && (
            <MedianGapRow ecartMediane={ecartMediane} unite={unite} sensSouhaite={sensSouhaite} />
          )}
        </ul>
      </div>
    </section>
  )
}

// Libellé d'un bloc de la synthèse, suivi en gris de ce qui le précise : le
// référentiel comparé, la modalité sélectionnée.
function SyntheseLabel({
  details,
  children,
}: {
  details: ReadonlyArray<string | null>
  children: ReactNode
}) {
  const shownDetails = details.filter((detail) => detail !== null)
  return (
    <p className="text-[13px] font-medium leading-[18px] text-text-muted">
      {children}
      {shownDetails.length > 0 && (
        <span className="ml-1.5 font-normal text-text-subtle">{shownDetails.join(' · ')}</span>
      )}
    </p>
  )
}

const describeMedianPosition = (sign: number): string => {
  if (sign > 0) return 'au-dessus'
  if (sign < 0) return 'au-dessous'
  return 'à la médiane'
}

// Ligne de comparaison : libellé à gauche, valeur à droite, précédée d'une note en
// petit gris (« meilleure valeur », position par rapport à la médiane).
function ComparisonLine({
  label,
  note,
  children,
}: {
  label: string
  note?: string | null | undefined
  children: ReactNode
}) {
  return (
    <li className="flex items-baseline justify-between gap-3 py-2 text-sm">
      <span className="text-text">{label}</span>
      <span className="whitespace-nowrap font-medium tabular-nums">
        {note && <span className="mr-2.5 text-xs font-normal text-text-subtle">{note}</span>}
        {children}
      </span>
    </li>
  )
}

function ComparisonUnite({ unite }: { unite: UniteIndicateurApiModel | null }) {
  if (!unite?.abbreviation) return null
  return <span className="ml-1 text-[13px] font-normal text-text-subtle">{unite.abbreviation}</span>
}

function ComparisonRow({
  label,
  value,
  unite,
  note = null,
}: {
  label: string
  value: number | null
  unite: UniteIndicateurApiModel | null
  note?: string | null
}) {
  if (value === null) {
    return (
      <ComparisonLine label={label}>
        <span className="font-normal text-text-subtle">-</span>
      </ComparisonLine>
    )
  }
  return (
    <ComparisonLine label={label} note={note}>
      {formatNumberFr(value)}
      <ComparisonUnite unite={unite} />
    </ComparisonLine>
  )
}

// Même libellé dans les deux sens ; le signe est conservé, la couleur suit le sens.
function MedianGapRow({
  ecartMediane,
  unite,
  sensSouhaite,
}: {
  ecartMediane: number
  unite: UniteIndicateurApiModel | null
  sensSouhaite: SensSouhaite
}) {
  const sign = displayedDifferenceSign(ecartMediane)
  const interpretation = interpretDifference({ difference: sign, sensSouhaite })
  const label = INTERPRETATION_LABEL_FR[interpretation]
  const position = describeMedianPosition(sign)
  return (
    <ComparisonLine label="Écart à la médiane" note={label ? `${position}, ${label}` : position}>
      <span className={TEXT_CLASS_BY_INTERPRETATION[interpretation]}>
        {formatDifferenceFr(ecartMediane)}
      </span>
      <ComparisonUnite unite={unite} />
    </ComparisonLine>
  )
}
