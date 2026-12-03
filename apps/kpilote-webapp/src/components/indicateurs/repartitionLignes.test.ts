import { type IndividuApiModel } from '@pilote/kpilote-shared/individu'
import { type ValeursRemarquablesContributionApiModel } from '@pilote/kpilote-shared/valeurAvancement'
import { describe, expect, it } from 'vitest'

import { buildRepartitionLignes, nextTriValeur } from '@/components/indicateurs/repartitionLignes'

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
      tri: 'valeur-desc',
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
      tri: 'valeur-desc',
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
      tri: 'valeur-desc',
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
      tri: 'valeur-desc',
      individus: [individu({ id: 'IND-1', nom: 'A' })],
      contributions: [
        contribution({ individu: 'IND-1', valeur: 10 }),
        contribution({ individu: 'IND-9', valeur: 20 }),
      ],
    })

    expect(lignes).toEqual([{ individuId: 'IND-1', nom: 'A', valeur: 10, ratio: 1 }])
  })

  const regions = {
    individus: [
      individu({ id: 'REG-11', nom: 'Île-de-France' }),
      individu({ id: 'REG-32', nom: 'Hauts-de-France' }),
      individu({ id: 'REG-84', nom: 'Auvergne-Rhône-Alpes' }),
      individu({ id: 'REG-93', nom: 'Provence-Alpes-Côte d’Azur' }),
    ],
    contributions: [
      contribution({ individu: 'REG-11', valeur: 78.9 }),
      contribution({ individu: 'REG-32', valeur: 71.2 }),
      contribution({ individu: 'REG-84', valeur: 67.5 }),
      contribution({ individu: 'REG-93', valeur: 69.8 }),
    ],
  }

  it('trie par valeur croissante', () => {
    const lignes = buildRepartitionLignes({ ...regions, tri: 'valeur-asc' })

    expect(lignes.map((ligne) => ligne.nom)).toEqual([
      'Auvergne-Rhône-Alpes',
      'Provence-Alpes-Côte d’Azur',
      'Hauts-de-France',
      'Île-de-France',
    ])
  })

  it('trie par nom dans l’ordre alphabétique français', () => {
    const lignes = buildRepartitionLignes({ ...regions, tri: 'nom' })

    expect(lignes.map((ligne) => ligne.nom)).toEqual([
      'Auvergne-Rhône-Alpes',
      'Hauts-de-France',
      'Île-de-France',
      'Provence-Alpes-Côte d’Azur',
    ])
  })
})

describe('nextTriValeur', () => {
  it('inverse l’ordre des valeurs', () => {
    expect(nextTriValeur('valeur-desc')).toBe('valeur-asc')
    expect(nextTriValeur('valeur-asc')).toBe('valeur-desc')
  })

  it('revient à l’ordre décroissant depuis le tri par nom', () => {
    expect(nextTriValeur('nom')).toBe('valeur-desc')
  })
})
