import { useSuspenseQueries } from '@tanstack/react-query'
import { Gauge, Pencil } from 'lucide-react'

import { type IndicateurIndividuCommentaireType } from '@/api/commentaires'
import { useCommentaireConfig } from '@/components/commentaires/CommentaireConfigContext'
import { Button } from '@pilote/kpilote-ui/Button'

const TYPE_COMMENTAIRE: IndicateurIndividuCommentaireType = 'DEFAUT'
const TYPE_CONFIANCE: IndicateurIndividuCommentaireType = 'CONFIANCE'

// Chaque bouton ouvre un brouillon dans sa liste. Un brouillon déjà en cours se
// reprend dans la liste : le bouton de son type disparaît, comme dans la liste.
export function IndicateurCommentairesActions() {
  const config = useCommentaireConfig()
  const canWrite = config.useCanWrite()
  const creerCommentaire = config.useCreerCommentaire(TYPE_COMMENTAIRE)
  const creerConfiance = config.useCreerCommentaire(TYPE_CONFIANCE)
  const [{ data: brouillonCommentaire }, { data: brouillonConfiance }] = useSuspenseQueries({
    queries: [
      config.brouillonQueryOptions(TYPE_COMMENTAIRE),
      config.brouillonQueryOptions(TYPE_CONFIANCE),
    ],
  })
  if (!canWrite) return null

  return (
    <div className="flex flex-wrap gap-3">
      {brouillonCommentaire ? null : (
        <Button
          variant="secondary"
          type="button"
          onClick={() =>
            creerCommentaire.mutate({ type: TYPE_COMMENTAIRE, contenu: '', statut: 'BROUILLON' })
          }
          disabled={creerCommentaire.isPending}
        >
          <Pencil />
          Ajouter un commentaire
        </Button>
      )}
      {brouillonConfiance ? null : (
        <Button
          type="button"
          onClick={() =>
            creerConfiance.mutate({ type: TYPE_CONFIANCE, contenu: '', statut: 'BROUILLON' })
          }
          disabled={creerConfiance.isPending}
        >
          <Gauge />
          Mettre à jour le niveau de confiance
        </Button>
      )}
    </div>
  )
}
