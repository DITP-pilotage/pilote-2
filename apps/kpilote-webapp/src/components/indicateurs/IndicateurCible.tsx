import { type UniteIndicateurApiModel } from '@pilote/kpilote-shared/indicateur'

import { ProgressBar } from '@pilote/kpilote-ui/ProgressBar'
import { Text } from '@pilote/kpilote-ui/Typography'
import { formatMonthYearNumericFr, formatNumberFr } from '@/lib/format'

// `tauxProgression` vaut null quand l'API ne calcule pas de taux alors qu'un
// objectif existe (indicateur à la baisse, cible à 0).
type Cible = { tauxProgression: number | null; valeurCible: number; dateCible: string }

const TAUX_CLASS_NAME = 'text-sm font-bold tabular-nums text-text-muted'

// Bloc commun à la carte et à la fiche. Sans cible, il garde sa place et sa forme
// (barre vide) : les blocs qui suivent restent alignés d'une carte à l'autre.
// « Pas de cible attendue » et « Cible attendue non renseignée » se distingueront
// avec PIL-2004.
export function IndicateurCible({
  cible,
  unite,
}: {
  cible: Cible | null
  unite: UniteIndicateurApiModel | null
}) {
  return (
    <div>
      <div className="flex items-baseline justify-between">
        <Text variant="kicker" tone="muted" as="p">
          Cible
        </Text>
        <CibleTaux cible={cible} />
      </div>
      <CibleBarre cible={cible} />
      <div className="mt-2 text-right">
        <Text variant="caption" tone="muted">
          {cible ? (
            <>
              Objectif :{' '}
              <span className="font-semibold text-text-muted">
                {formatNumberFr(cible.valeurCible, unite)}
              </span>{' '}
              · {formatMonthYearNumericFr(cible.dateCible)}
            </>
          ) : (
            'Cible non renseignée'
          )}
        </Text>
      </div>
    </div>
  )
}

// Le tiret est muet pour un lecteur d'écran : la barre ou la ligne du bas dit déjà
// pourquoi il n'y a pas de taux.
function CibleTaux({ cible }: { cible: Cible | null }) {
  const taux = cible?.tauxProgression ?? null
  if (taux === null) {
    return (
      <span aria-hidden="true" className={TAUX_CLASS_NAME}>
        -
      </span>
    )
  }
  return <span className={TAUX_CLASS_NAME}>{formatNumberFr(taux)} %</span>
}

// Sans cible, une piste vide. Avec une cible mais sans taux, `ProgressBar` rend sa
// piste hachurée : une barre vide se lirait « 0 % ».
function CibleBarre({ cible }: { cible: Cible | null }) {
  if (cible === null) {
    return <div aria-hidden="true" className="mt-2 h-2 rounded-full bg-primary/20" />
  }
  const taux = cible.tauxProgression
  const label =
    taux === null
      ? "Progression vers l'objectif non calculable"
      : `Progression vers l'objectif : ${formatNumberFr(taux)} %`
  return <ProgressBar value={taux} tone="primary" label={label} className="mt-2" />
}
