import { findIndividuInStacks, type ReferentielGroup } from '@/lib/individus/hierarchy'

// Individu sur lequel la carte est lue, nommé par son stack (« Territoire : France »).
// Sans individu connu, la ligne disparaît : un tiret seul ne dit rien.
export function IndicateurCardIndividu({
  groups,
  individuId,
}: {
  groups: ReadonlyArray<ReferentielGroup>
  individuId: string | undefined
}) {
  const individu = individuId ? findIndividuInStacks({ groups, individuId }) : null
  if (!individu) return null
  return (
    <p className="mt-0.5 truncate text-[13px] leading-[18px] text-text-muted">
      {individu.stackNom} : {individu.individuNom}
    </p>
  )
}
