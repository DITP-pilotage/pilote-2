import { type ListIndicateursQuery } from '@pilote/kpilote-shared/indicateur'

import { isAdminPrincipal, requireCurrentPrincipalId } from '@/framework/auth/userContext'
import { type Prisma } from '@/generated/prisma/client'
import { withIndicateurReadPermission } from '@/indicateur/permissions'

// Indicateurs que le principal lit et que les filtres de liste retiennent : la
// liste et les compteurs de situation partent du même périmètre.
export const buildIndicateursWhere = (
  query: Pick<
    ListIndicateursQuery,
    'recherche' | 'rechercheIdentifiant' | 'ids' | 'acces' | 'epingle'
  >,
): Prisma.IndicateurWhereInput => {
  const principalId = requireCurrentPrincipalId()
  const filters: Prisma.IndicateurWhereInput = {}
  if (query.recherche) {
    filters.nom = { contains: query.recherche, mode: 'insensitive' }
  }
  const publicId: Prisma.StringFilter<'Indicateur'> = {}
  if (query.rechercheIdentifiant) {
    publicId.contains = query.rechercheIdentifiant
    publicId.mode = 'insensitive'
  }
  if (query.ids && query.ids.length > 0) {
    publicId.in = query.ids
  }
  if (Object.keys(publicId).length > 0) filters.publicId = publicId
  // Toutes les actions de permission donnent la lecture : avoir une permission suffit.
  // Le filtre s'ajoute au contrôle de lecture et s'applique aussi aux admins.
  if (query.acces === 'attribue') {
    filters.OR = [
      { permissions: { some: { principalId } } },
      { collections: { some: { collection: { permissions: { some: { principalId } } } } } },
    ]
  }
  // L'id d'un utilisateur est celui de son principal ; une clé API n'a pas d'épingle.
  if (query.epingle === true) filters.epingles = { some: { utilisateurId: principalId } }
  if (query.epingle === false) filters.epingles = { none: { utilisateurId: principalId } }
  // Le bypass ADMIN (administre PUBLIC + PRIVÉ) est géré dans withIndicateurReadPermission.
  return withIndicateurReadPermission(filters, principalId, { isAdmin: isAdminPrincipal() })
}
