import { type DateTrunc } from '@pilote/kpilote-shared/dates'

import { type Bucket, parseBucket } from '@/framework/bucket'
import { db } from '@/framework/persistence/dbStore'
import {
  getPremieresValeursTronqueesForIndividus,
  getValeursTronqueesForIndividus,
} from '@/generated/prisma/sql'
import { celluleKey, type SaisiesCellule } from '@/valeurAvancement/cellule'
import { type SaisieTronquee } from '@/valeurAvancement/resolveSerieNoeud'
import { type SerieWindow } from '@/valeurAvancement/serieWindow'

type SaisieTronqueeRow = Omit<getValeursTronqueesForIndividus.Result, 'indicateurId'>

type SaisiesTronqueesParams = {
  indicateurId: string
  individuIds: ReadonlyArray<string>
  dateTrunc: DateTrunc
  combinaisonIds: ReadonlyArray<string> | null
  window: SerieWindow
}

// La première saisie de chaque cellule, ou ses N dernières (toutes sans limite).
const querySaisiesTronquees = ({
  indicateurId,
  individuIds,
  dateTrunc,
  combinaisonIds,
  window,
}: SaisiesTronqueesParams) => {
  const combinaisons = combinaisonIds === null ? null : [...combinaisonIds]
  if (window.type === 'FIRST') {
    return db().$queryRawTyped(
      getPremieresValeursTronqueesForIndividus(
        indicateurId,
        [...individuIds],
        dateTrunc,
        combinaisons,
      ),
    )
  }
  return db().$queryRawTyped(
    getValeursTronqueesForIndividus(
      [indicateurId],
      [...individuIds],
      dateTrunc,
      combinaisons,
      window.type === 'LAST' ? window.count : null,
    ),
  )
}

// Saisies tronquées, par cellule. `combinaisonIds` à null : toutes les
// combinaisons de l'indicateur.
export const loadSaisiesTronquees = async ({
  dateByIso,
  ...params
}: SaisiesTronqueesParams & { dateByIso: Map<string, Bucket> }): Promise<SaisiesCellule[]> => {
  if (params.individuIds.length === 0) return []
  const rows = await querySaisiesTronquees(params)
  return toSaisiesCellules({ rows, dateByIso })
}

// Les lignes d'une requête de saisies, regroupées par cellule. Les dates passent par
// `dateByIso` : une seule instance par date distincte.
export const toSaisiesCellules = ({
  rows,
  dateByIso,
}: {
  rows: ReadonlyArray<SaisieTronqueeRow>
  dateByIso: Map<string, Bucket>
}): SaisiesCellule[] => {
  const cellules = new Map<string, SaisiesCellule & { saisies: SaisieTronquee[] }>()
  for (const row of rows) {
    if (!row.bucket) continue
    const cellule = { individuId: row.individuId, combinaisonId: row.combinaisonId }
    const key = celluleKey(cellule)
    const current = cellules.get(key) ?? { ...cellule, saisies: [] }
    current.saisies.push({
      bucket: sharedBucket({ dateByIso, iso: row.bucket }),
      dateOrigine: sharedBucket({ dateByIso, iso: row.dateOrigine }),
      valeur: row.valeur,
    })
    cellules.set(key, current)
  }
  return [...cellules.values()]
}

const sharedBucket = ({
  dateByIso,
  iso,
}: {
  dateByIso: Map<string, Bucket>
  iso: string
}): Bucket => {
  const known = dateByIso.get(iso)
  if (known) return known
  const bucket = parseBucket(iso)
  dateByIso.set(iso, bucket)
  return bucket
}
