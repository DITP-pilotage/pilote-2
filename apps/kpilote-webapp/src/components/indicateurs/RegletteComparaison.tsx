import { labelStyleOnAxe } from '@/components/indicateurs/axePosition'
import { PointSurAxe } from '@/components/indicateurs/PointSurAxe'
import { type Reglette } from '@/components/indicateurs/reglette'
import { SyntheseLabel } from '@/components/indicateurs/SyntheseLabel'
import { formatNumberFr } from '@/lib/format'

// La valeur de l'individu située parmi celles de ses pairs. La médiane s'écrit
// au-dessus de l'axe, les bornes en dessous : un libellé de médiane proche d'une
// extrémité ne recouvre jamais celui d'une borne. La valeur du point n'est pas
// répétée : c'est celle affichée en grand dans le même bloc.
export function RegletteComparaison({
  reglette,
  details,
}: {
  /** Null quand la comparaison est indisponible. */
  reglette: Reglette | null
  details: ReadonlyArray<string | null>
}) {
  return (
    <div>
      <SyntheseLabel details={details}>Données de comparaison</SyntheseLabel>
      {reglette === null ? (
        <p className="mt-2 text-sm text-text-subtle">Comparaison indisponible</p>
      ) : (
        <div className="mt-2 text-xs tabular-nums text-text-subtle">
          <div className="relative h-4">
            {reglette.mediane ? (
              <span
                className="absolute top-0 whitespace-nowrap"
                style={labelStyleOnAxe(reglette.mediane.position)}
              >
                Médiane {formatNumberFr(reglette.mediane.valeur)}
              </span>
            ) : null}
          </div>
          <div className="py-2">
            <PointSurAxe
              position={reglette.position}
              medianePosition={reglette.mediane?.position ?? null}
              isCurrent
            />
          </div>
          <div className="flex flex-wrap justify-between gap-x-3 px-1.25">
            <span>Min. {formatNumberFr(reglette.min)}</span>
            <span className="ml-auto">Max. {formatNumberFr(reglette.max)}</span>
          </div>
        </div>
      )}
    </div>
  )
}
