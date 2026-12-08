import { describe, expect, it, vi } from 'vitest'

import { buildActionsEcriture } from '@/components/indicateurs/commentaires/actionsEcriture'

const VALUES = { contenu: '<p>Texte</p>' }

describe('buildActionsEcriture', () => {
  it("n'offre qu'« Enregistrer » pour un élément publié", () => {
    const enregistrer = vi.fn()
    const actions = buildActionsEcriture({ publie: true, publicationBloquee: false, enregistrer })

    expect(actions.map((action) => action.label)).toEqual(['Enregistrer'])
    void actions[0].onSubmit(VALUES)
    expect(enregistrer).toHaveBeenCalledWith(VALUES, undefined)
  })

  it('enregistre le brouillon ou publie un élément non publié', () => {
    const enregistrer = vi.fn()
    const actions = buildActionsEcriture({ publie: false, publicationBloquee: false, enregistrer })

    expect(actions.map((action) => action.label)).toEqual(['Enregistrer le brouillon', 'Publier'])
    void actions[1]?.onSubmit(VALUES)
    expect(enregistrer).toHaveBeenCalledWith(VALUES, 'PUBLIE')
  })

  it('bloque la publication sans bloquer le brouillon', () => {
    const actions = buildActionsEcriture({
      publie: false,
      publicationBloquee: true,
      enregistrer: vi.fn(),
    })

    expect(actions.map((action) => action.disabled === true)).toEqual([false, true])
  })

  it("bloque l'enregistrement d'un élément publié qui ne pourrait plus l'être", () => {
    const actions = buildActionsEcriture({
      publie: true,
      publicationBloquee: true,
      enregistrer: vi.fn(),
    })

    expect(actions.map((action) => action.disabled === true)).toEqual([true])
  })
})
