import { type IndividuApiModel } from '@pilote/kpilote-shared/individu'
import { type ValeursRemarquablesContributionApiModel } from '@pilote/kpilote-shared/valeurAvancement'
import { describe, expect, it } from 'vitest'

import { buildRepartitionLignes } from '@/components/indicateurs/repartitionLignes'

const individu = ({ id, nom }: { id: string; nom: string }): IndividuApiModel => ({
  id,
  nom,
  referentiel: 'REF-BASSIN',
  parents: [],
  metadata: {},
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
})

const contribution = ({
  individu: individuId,
  valeur,
}: {
  individu: string
  valeur: number
}): ValeursRemarquablesContributionApiModel => ({
  individu: individuId,
  valeur,
  date: '2025-12-01',
  source: 'saisie',
})

describe('buildRepartitionLignes', () => {
  it('trie les individus par valeur décroissante, puis par nom', () => {
    const lignes = buildRepartitionLignes({
      individus: [
        individu({ id: 'IND-1', nom: 'Corse' }),
        individu({ id: 'IND-2', nom: 'Rhône-Méditerranée' }),
        individu({ id: 'IND-3', nom: 'Adour-Garonne' }),
        individu({ id: 'IND-4', nom: 'Artois-Picardie' }),
      ],
      contributions: [
        contribution({ individu: 'IND-1', valeur: 96.4 }),
        contribution({ individu: 'IND-2', valeur: 12480.3 }),
        contribution({ individu: 'IND-3', valeur: 96.4 }),
        contribution({ individu: 'IND-4', valeur: 762.23 }),
      ],
    })

    expect(lignes.map((ligne) => ligne.nom)).toEqual([
      'Rhône-Méditerranée',
      'Artois-Picardie',
      'Adour-Garonne',
      'Corse',
    ])
  })

  it('rapporte la longueur de chaque barre à la plus grande valeur', () => {
    const lignes = buildRepartitionLignes({
      individus: [individu({ id: 'IND-1', nom: 'A' }), individu({ id: 'IND-2', nom: 'B' })],
      contributions: [
        contribution({ individu: 'IND-1', valeur: 200 }),
        contribution({ individu: 'IND-2', valeur: 50 }),
      ],
    })

    expect(lignes.map((ligne) => ligne.ratio)).toEqual([1, 0.25])
  })

  it("ne dessine pas de barre pour une valeur négative ou quand aucune valeur n'est positive", () => {
    const lignes = buildRepartitionLignes({
      individus: [individu({ id: 'IND-1', nom: 'A' }), individu({ id: 'IND-2', nom: 'B' })],
      contributions: [
        contribution({ individu: 'IND-1', valeur: 0 }),
        contribution({ individu: 'IND-2', valeur: -10 }),
      ],
    })

    expect(lignes.map((ligne) => ligne.ratio)).toEqual([0, 0])
  })

  it("ignore une contribution dont l'individu n'est pas dans le référentiel", () => {
    const lignes = buildRepartitionLignes({
      individus: [individu({ id: 'IND-1', nom: 'A' })],
      contributions: [
        contribution({ individu: 'IND-1', valeur: 10 }),
        contribution({ individu: 'IND-9', valeur: 20 }),
      ],
    })

    expect(lignes).toEqual([{ individuId: 'IND-1', nom: 'A', valeur: 10, ratio: 1 }])
  })
})
