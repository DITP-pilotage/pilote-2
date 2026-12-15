import { CardSection } from '@pilote/kpilote-ui/CardSection'
import { useSuspenseQuery } from '@tanstack/react-query'

import { labelStyleOnAxis } from '@/components/indicateurs/axisPosition'
import { buildMedianeViewModel } from '@/components/indicateurs/medianeViewModel'
import { MedianeViewPoint } from '@/components/indicateurs/MedianeViewPoint'
import { formatNumberFr } from '@/lib/format'
import { indicateurValeursRemarquablesQueryOptions } from '@/queries/indicateurs'

// La valeur de l'individu située parmi celles de ses pairs. La médiane s'écrit
// au-dessus de l'axe, les bornes en dessous : un libellé de médiane proche d'une
// extrémité ne recouvre jamais celui d'une borne. La valeur du point n'est pas
// répétée : c'est celle affichée en grand dans le même bloc.
export function MedianeView({
  indicateurId,
  referentielId,
  individuId,
  modalites,
  details,
}: {
  indicateurId: string
  referentielId: string
  /** Individu observé : son point est placé sur l'axe. */
  individuId: string
  modalites: ReadonlyArray<string>
  /** Ce que la comparaison couvre : référentiel, modalité, unité. */
  details: string
}) {
  const { data: remarquables } = useSuspenseQuery(
    indicateurValeursRemarquablesQueryOptions(indicateurId, referentielId, modalites),
  )
  const valeursReferentiel = remarquables.items.find((item) => item.referentiel === referentielId)
  const viewModel = buildMedianeViewModel({
    contributions: valeursReferentiel?.contributions ?? [],
    min: valeursReferentiel?.min ?? null,
    max: valeursReferentiel?.max ?? null,
    mediane: valeursReferentiel?.mediane ?? null,
    individuId,
  })

  return (
    <CardSection label="Données de comparaison" details={details}>
      {viewModel === null ? (
        <p className="text-sm text-text-subtle">Comparaison indisponible</p>
      ) : (
        <div className="text-xs tabular-nums text-text-subtle">
          <div className="relative h-4">
            {viewModel.mediane ? (
              <span
                className="absolute top-0 whitespace-nowrap"
                style={labelStyleOnAxis(viewModel.mediane.position)}
              >
                Médiane {formatNumberFr(viewModel.mediane.valeur)}
              </span>
            ) : null}
          </div>
          <div className="py-2">
            <MedianeViewPoint
              position={viewModel.position}
              medianePosition={viewModel.mediane?.position ?? null}
              isCurrent
            />
          </div>
          <div className="flex flex-wrap justify-between gap-x-3 px-1.25">
            <span>Min. {formatNumberFr(viewModel.min)}</span>
            <span className="ml-auto">Max. {formatNumberFr(viewModel.max)}</span>
          </div>
        </div>
      )}
    </CardSection>
  )
}
