import { type UniteIndicateurApiModel } from '@pilote/kpilote-shared/indicateur'

import { ProgressBar } from '@pilote/kpilote-ui/ProgressBar'
import { clsxm } from '@/lib/clsxm'
import { formatMonthYearNumericFr, formatNumberFr } from '@/lib/format'

// `tauxProgression` vaut null quand l'API ne calcule pas de taux alors qu'un
// objectif existe (indicateur à la baisse, cible à 0).
type Cible = { tauxProgression: number | null; valeurCible: number; dateCible: string }

const TAUX_CLASS_NAME = 'font-medium tabular-nums text-text'

// Bloc commun à la carte et à la fiche. Sans cible, il garde sa place et sa forme
// (barre vide) : les blocs qui suivent restent alignés d'une carte à l'autre.
// « Pas de cible attendue » et « Cible attendue non renseignée » se distingueront
// avec PIL-2004.
export function IndicateurCible({
  cible,
  unite,
  compact = false,
}: {
  cible: Cible | null
  unite: UniteIndicateurApiModel | null
  // Sur une carte : la barre se rapproche de son libellé, et la ligne de l'objectif
  // garde sa hauteur même vide pour que les cartes voisines restent alignées.
  compact?: boolean
}) {
  const barClassName = compact ? 'mt-1.5' : 'mt-2'
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3 text-[13px] leading-[18px]">
        <span className="text-text-muted">Cible</span>
        <CibleTaux cible={cible} />
      </div>
      <CibleBarre cible={cible} className={barClassName} />
      <CibleObjectif cible={cible} unite={unite} compact={compact} />
    </div>
  )
}

// Le tiret est muet pour un lecteur d'écran : la barre hachurée dit déjà pourquoi il
// n'y a pas de taux.
function CibleTaux({ cible }: { cible: Cible | null }) {
  if (cible === null) return <span className="text-text-subtle">Non renseignée</span>
  if (cible.tauxProgression === null) {
    return (
      <span aria-hidden="true" className={TAUX_CLASS_NAME}>
        -
      </span>
    )
  }
  return <span className={TAUX_CLASS_NAME}>{formatNumberFr(cible.tauxProgression)} %</span>
}

// Sans cible, une piste vide. Avec une cible mais sans taux, `ProgressBar` rend sa
// piste hachurée : une barre vide se lirait « 0 % ».
function CibleBarre({ cible, className }: { cible: Cible | null; className: string }) {
  if (cible === null) {
    return <div aria-hidden="true" className={clsxm('h-1 rounded-xs bg-border', className)} />
  }
  const taux = cible.tauxProgression
  const label =
    taux === null
      ? "Progression vers l'objectif non calculable"
      : `Progression vers l'objectif : ${formatNumberFr(taux)} %`
  return <ProgressBar value={taux} tone="primary" label={label} className={className} />
}

function CibleObjectif({
  cible,
  unite,
  compact,
}: {
  cible: Cible | null
  unite: UniteIndicateurApiModel | null
  compact: boolean
}) {
  if (cible === null) {
    // Ligne vide de la hauteur d'un objectif : elle n'existe que pour l'alignement des cartes.
    return compact ? <div aria-hidden="true" className="mt-1.5 h-4" /> : null
  }
  return (
    <p className="mt-1.5 text-xs text-text-subtle">
      Objectif : {formatNumberFr(cible.valeurCible, unite)} au{' '}
      {formatMonthYearNumericFr(cible.dateCible)}
    </p>
  )
}
