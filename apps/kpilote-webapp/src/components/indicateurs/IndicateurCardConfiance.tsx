import { type DernierNiveauConfianceApiModel } from '@pilote/kpilote-shared/niveauConfiance'
import { CardSection } from '@pilote/kpilote-ui/CardSection'

import { CategorieConfiancePill } from '@/components/indicateurs/CategorieConfiancePill'
import { NON_RENSEIGNE } from '@/components/widgets/carteConfiance'

// Dernière rubrique de la carte : même libellé et même badge que sur la fiche, y compris
// sans niveau publié. Les cartes voisines restent ainsi alignées.
export function IndicateurCardConfiance({
  dernierNiveau,
}: {
  dernierNiveau: DernierNiveauConfianceApiModel | null
}) {
  return (
    <div className="border-t border-border-subtle pt-4">
      <CardSection label="Niveau de confiance">
        <CategorieConfiancePill categorie={dernierNiveau?.indice ?? NON_RENSEIGNE} />
      </CardSection>
    </div>
  )
}
