import { analyticsEvents } from '@pilote/kpilote-shared/analytics/events'

import { analytics } from '@/analytics/tracker'
import { FieldIndividuSelect } from '@/components/indicateurs/FieldIndividuSelect'
import { type ReferentielGroup } from '@/lib/individus/hierarchy'
import { buildSelectors, removeIndividu, selectIndividu } from '@/lib/individus/selection'

// Un sélecteur d'individu par stack de référentiels, sur une ligne, libellé à gauche.
// Chaque sélecteur prend la largeur de sa valeur, dans des bornes : un seul stack ne
// s'étire pas sur toute la page, plusieurs stacks passent à la ligne quand la place
// manque. Choisir un individu remplace celui de son stack ; le retirer libère le stack.
export function IndividuSelectors({
  groups,
  selection,
  onChange,
}: {
  groups: ReadonlyArray<ReferentielGroup>
  selection: ReadonlyArray<string>
  onChange: (selection: string[]) => void
}) {
  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
      {buildSelectors({ groups, selection }).map((selector) => (
        <FieldIndividuSelect
          key={selector.group.referentiel.id}
          label={selector.group.referentiel.nom}
          referentielIds={selector.referentielIds}
          value={selector.value}
          placeholder={selector.placeholder}
          inline
          className="w-auto min-w-[11.875rem] max-w-[18rem]"
          onChange={({ individu, referentiel }) => {
            analytics.trackEvent(
              analyticsEvents.dashboard.individuChange({ referentiel_id: referentiel }),
            )
            onChange(selectIndividu({ selection, groups, individu }))
          }}
          onClear={() => onChange(removeIndividu({ selection, individu: selector.value }))}
        />
      ))}
    </div>
  )
}
