import { describe, expect, it } from 'vitest'

import { planEnregistrementNiveau } from '@/components/indicateurs/commentaires/planEnregistrementNiveau'

const NIVEAU = {
  niveauConfianceId: '0192d4a0-0000-7000-8000-000000000201',
  indice: 'OBJECTIF_COMPROMIS',
} as const

describe('planEnregistrementNiveau', () => {
  it("crée le niveau d'un nouveau brouillon sans réécrire son contenu", () => {
    expect(
      planEnregistrementNiveau({
        commentaireExiste: false,
        niveauCourant: undefined,
        indiceChoisi: 'APPUIS_NECESSAIRE',
        statut: undefined,
      }),
    ).toEqual({
      niveau: { action: 'creer', indice: 'APPUIS_NECESSAIRE' },
      mettreAJourCommentaire: false,
    })
  })

  it('publie un nouvel élément après avoir créé son niveau', () => {
    expect(
      planEnregistrementNiveau({
        commentaireExiste: false,
        niveauCourant: undefined,
        indiceChoisi: 'OBJECTIF_SECURISE',
        statut: 'PUBLIE',
      }),
    ).toEqual({
      niveau: { action: 'creer', indice: 'OBJECTIF_SECURISE' },
      mettreAJourCommentaire: true,
    })
  })

  it('modifie un niveau existant qui change', () => {
    expect(
      planEnregistrementNiveau({
        commentaireExiste: true,
        niveauCourant: NIVEAU,
        indiceChoisi: 'OBJECTIF_ATTEIGNABLE',
        statut: undefined,
      }).niveau,
    ).toEqual({
      action: 'modifier',
      niveauConfianceId: NIVEAU.niveauConfianceId,
      indice: 'OBJECTIF_ATTEIGNABLE',
    })
  })

  it("n'écrit pas un niveau inchangé ou absent", () => {
    const base = { commentaireExiste: true, niveauCourant: NIVEAU, statut: undefined }

    expect(
      planEnregistrementNiveau({ ...base, indiceChoisi: 'OBJECTIF_COMPROMIS' }).niveau,
    ).toBeNull()
    expect(planEnregistrementNiveau({ ...base, indiceChoisi: undefined }).niveau).toBeNull()
  })
})
