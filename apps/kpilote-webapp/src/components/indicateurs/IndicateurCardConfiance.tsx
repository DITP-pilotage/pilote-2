import { type DernierNiveauConfianceApiModel } from '@pilote/kpilote-shared/niveauConfiance'

import { CategorieConfiancePill } from '@/components/indicateurs/CategorieConfiancePill'

// Dernière ligne de la carte : le niveau de confiance porte le même badge météo que
// sur la fiche. Sans niveau, un texte gris suffit. La ligne a la hauteur du badge dans
// les deux cas : les cartes voisines restent alignées.
export function IndicateurCardConfiance({
  dernierNiveau,
}: {
  dernierNiveau: DernierNiveauConfianceApiModel | null
}) {
  return (
    <div className="mt-2.5 border-t border-border-subtle pt-2.5">
      <div className="flex h-6 items-center justify-between gap-3 text-[13px]">
        <span className="text-text-muted">Confiance</span>
        {dernierNiveau ? (
          <CategorieConfiancePill categorie={dernierNiveau.indice} />
        ) : (
          <span className="text-text-subtle">Non renseigné</span>
        )}
      </div>
    </div>
  )
}
