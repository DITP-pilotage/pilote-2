import { db } from '@/framework/persistence/dbStore'

// Valeurs saisies sur une combinaison qui contient la modalité, tous axes
// confondus. Les valeurs de ses descendants n'en font pas partie.
export const countValeursForModalite = ({ modaliteId }: { modaliteId: string }): Promise<number> =>
  db().valeurAvancement.count({
    where: { combinaison: { modalites: { some: { modaliteId } } } },
  })

// Parmi elles, celles qu'un enfant ajouté cesserait de lire : toutes, sauf celles des
// indicateurs qui ne calculent pas l'axe de la modalité (NONE), où chaque niveau se lit.
export const countValeursCalculeesForModalite = ({
  modaliteId,
  axeId,
}: {
  modaliteId: string
  axeId: string
}): Promise<number> =>
  db().valeurAvancement.count({
    where: {
      combinaison: { modalites: { some: { modaliteId } } },
      indicateur: { axes: { none: { axeId, fonction: 'NONE' } } },
    },
  })
