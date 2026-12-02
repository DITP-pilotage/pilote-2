import { useSelectIndividu } from '@/components/indicateurs/useSelectIndividu'

// Un clic sur une zone sélectionne son individu sur la fiche indicateur.
export const useSelectIndividuOnCarte = ({
  referentielId,
  individuIdByJoinValue,
}: {
  referentielId: string
  individuIdByJoinValue: ReadonlyMap<string, string>
}): ((joinValue: string) => void) => {
  const selectIndividu = useSelectIndividu({ referentielId, source: 'map' })
  return (joinValue: string): void => {
    const individuId = individuIdByJoinValue.get(joinValue)
    if (!individuId) return
    selectIndividu(individuId)
  }
}
