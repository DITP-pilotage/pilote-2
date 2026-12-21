import { err, type Result } from 'neverthrow'

import { loadModalitesContext, type RequestedModalite } from '@/axe/requestedModalites'
import { type ModalitesDeclareesError, checkCelluleSaisissable } from '@/axe/rules'
import { type IndividuInconnuError } from '@/individu/rules'
import { resolveIndicateurAndIndividuForWriteData } from '@/indicateur/resolveIndicateurAndIndividuForWriteData'

type CelluleForWrite = {
  indicateur: { id: string; publicId: string }
  individu: { id: string; publicId: string }
  // Au plus une modalité par axe déclaré, dans l'ordre des axes ; un axe absent désigne sa marginale.
  modalites: RequestedModalite[]
}

type ResolveCelluleForWriteParams = {
  indicateurPublicId: string
  individuPublicId: string
  modalitePublicIds: ReadonlyArray<string>
}

type ResolveCelluleForWriteError = IndividuInconnuError | ModalitesDeclareesError

// Cible d'une écriture unitaire : l'individu (droits et rattachement à
// l'indicateur) et les modalités de la cellule.
export const resolveCelluleForWrite = async ({
  indicateurPublicId,
  individuPublicId,
  modalitePublicIds,
}: ResolveCelluleForWriteParams): Promise<Result<CelluleForWrite, ResolveCelluleForWriteError>> => {
  const resolved = await resolveIndicateurAndIndividuForWriteData({
    indicateurPublicId,
    individuPublicId,
  })
  if (resolved.isErr()) return err(resolved.error)
  const { indicateur, individu } = resolved.value

  const context = await loadModalitesContext({ indicateurId: indicateur.id, modalitePublicIds })
  return checkCelluleSaisissable({ context, modalitePublicIds }).map((modalites) => ({
    indicateur,
    individu,
    modalites,
  }))
}
