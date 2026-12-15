import { pluralize } from '@pilote/kpilote-shared/texte'

const scopeOf = (hasSelection: boolean): string =>
  hasSelection ? 'Sur le périmètre sélectionné' : 'À l’agrégat de référence'

const concernedOf = (total: number): string =>
  pluralize({
    count: total,
    singular: `${total} indicateur est concerné`,
    plural: `${total} indicateurs sont concernés`,
  })

// Sans données : les indicateurs du périmètre qu'aucun individu lu ne rend lisibles.
const withoutDataOf = (count: number): string | null => {
  if (count === 0) return null
  return pluralize({
    count,
    singular: 'L’indicateur restant est sans données.',
    plural: `Les ${count} restants sont sans données.`,
  })
}

// Phrase sous le bloc « En un coup d'œil ». Quand l'indicateur portera un paramètre
// « indice de confiance attendu », elle dira aussi ceux pour qui aucun indice n'est attendu.
// Sans indicateur dans le périmètre, la liste le dit déjà : pas de phrase.
export const situationSummary = ({
  total,
  scopeTotal,
  hasSelection,
}: {
  total: number
  scopeTotal: number
  hasSelection: boolean
}): string | null => {
  if (scopeTotal === 0) return null
  const concerned = `${scopeOf(hasSelection)}, ${concernedOf(total)} par l’indice de confiance.`
  const withoutData = withoutDataOf(scopeTotal - total)
  return withoutData ? `${concerned} ${withoutData}` : concerned
}
