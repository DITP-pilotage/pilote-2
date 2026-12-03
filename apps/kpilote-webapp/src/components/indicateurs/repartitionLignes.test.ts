import { type IndividuApiModel } from '@pilote/kpilote-shared/individu'
import { type ValeursRemarquablesContributionApiModel } from '@pilote/kpilote-shared/valeurAvancement'
import { describe, expect, it } from 'vitest'

import { buildRepartition, nextTriValeur } from '@/components/indicateurs/repartitionLignes'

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

describe('buildRepartition', () => {
  it('trie les individus par valeur décroissante, puis par nom', () => {
    const { lignes } = buildRepartition({
      tri: 'valeur-desc',
      mediane: null,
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

  it('place chaque point entre le minimum et le maximum observés', () => {
    const { lignes } = buildRepartition({
      tri: 'valeur-desc',
      mediane: null,
      individus: [
        individu({ id: 'IND-1', nom: 'A' }),
        individu({ id: 'IND-2', nom: 'B' }),
        individu({ id: 'IND-3', nom: 'C' }),
      ],
      contributions: [
        contribution({ individu: 'IND-1', valeur: 200 }),
        contribution({ individu: 'IND-2', valeur: 50 }),
        contribution({ individu: 'IND-3', valeur: 80 }),
      ],
    })

    expect(lignes.map((ligne) => ligne.position)).toEqual([1, 0.2, 0])
  })

  it('ne part pas de zéro : des valeurs proches se répartissent sur tout l’axe', () => {
    const { lignes } = buildRepartition({
      tri: 'valeur-asc',
      mediane: null,
      individus: [
        individu({ id: 'IND-1', nom: 'A' }),
        individu({ id: 'IND-2', nom: 'B' }),
        individu({ id: 'IND-3', nom: 'C' }),
      ],
      contributions: [
        contribution({ individu: 'IND-1', valeur: 81 }),
        contribution({ individu: 'IND-2', valeur: 83 }),
        contribution({ individu: 'IND-3', valeur: 85 }),
      ],
    })

    expect(lignes.map((ligne) => ligne.position)).toEqual([0, 0.5, 1])
  })

  it('place aussi les valeurs négatives entre les extrêmes', () => {
    const { lignes } = buildRepartition({
      tri: 'valeur-desc',
      mediane: null,
      individus: [individu({ id: 'IND-1', nom: 'A' }), individu({ id: 'IND-2', nom: 'B' })],
      contributions: [
        contribution({ individu: 'IND-1', valeur: 0 }),
        contribution({ individu: 'IND-2', valeur: -10 }),
      ],
    })

    expect(lignes.map((ligne) => ligne.position)).toEqual([1, 0])
  })

  it('centre les points quand toutes les valeurs sont égales', () => {
    const { lignes, axe } = buildRepartition({
      tri: 'valeur-desc',
      mediane: 10,
      individus: [individu({ id: 'IND-1', nom: 'A' }), individu({ id: 'IND-2', nom: 'B' })],
      contributions: [
        contribution({ individu: 'IND-1', valeur: 10 }),
        contribution({ individu: 'IND-2', valeur: 10 }),
      ],
    })

    expect(lignes.map((ligne) => ligne.position)).toEqual([0.5, 0.5])
    expect(axe).toEqual({ min: 10, max: 10, mediane: { valeur: 10, position: 0.5 } })
  })

  it("ignore une contribution dont l'individu n'est pas dans le référentiel", () => {
    const { lignes, axe } = buildRepartition({
      tri: 'valeur-desc',
      mediane: null,
      individus: [individu({ id: 'IND-1', nom: 'A' })],
      contributions: [
        contribution({ individu: 'IND-1', valeur: 10 }),
        contribution({ individu: 'IND-9', valeur: 20 }),
      ],
    })

    expect(lignes).toEqual([{ individuId: 'IND-1', nom: 'A', valeur: 10, position: 0.5 }])
    // L'axe ne s'étend pas jusqu'à une valeur qui n'a pas de ligne.
    expect(axe).toEqual({ min: 10, max: 10, mediane: null })
  })

  it('donne les bornes de l’axe et la position du repère de la médiane', () => {
    const { axe } = buildRepartition({
      tri: 'valeur-desc',
      mediane: 83,
      individus: [individu({ id: 'IND-1', nom: 'A' }), individu({ id: 'IND-2', nom: 'B' })],
      contributions: [
        contribution({ individu: 'IND-1', valeur: 81 }),
        contribution({ individu: 'IND-2', valeur: 85 }),
      ],
    })

    expect(axe).toEqual({ min: 81, max: 85, mediane: { valeur: 83, position: 0.5 } })
  })

  it('ne trace pas de repère sans médiane', () => {
    const { axe } = buildRepartition({
      tri: 'valeur-desc',
      mediane: null,
      individus: [individu({ id: 'IND-1', nom: 'A' }), individu({ id: 'IND-2', nom: 'B' })],
      contributions: [
        contribution({ individu: 'IND-1', valeur: 81 }),
        contribution({ individu: 'IND-2', valeur: 85 }),
      ],
    })

    expect(axe?.mediane).toBeNull()
  })

  it('arrête au bord de l’axe une médiane qui en sort', () => {
    const { axe } = buildRepartition({
      tri: 'valeur-desc',
      mediane: 90,
      individus: [individu({ id: 'IND-1', nom: 'A' }), individu({ id: 'IND-2', nom: 'B' })],
      contributions: [
        contribution({ individu: 'IND-1', valeur: 81 }),
        contribution({ individu: 'IND-2', valeur: 85 }),
      ],
    })

    expect(axe?.mediane).toEqual({ valeur: 90, position: 1 })
  })

  it("n'a ni ligne ni axe sans valeur", () => {
    const repartition = buildRepartition({
      tri: 'valeur-desc',
      mediane: null,
      individus: [individu({ id: 'IND-1', nom: 'A' })],
      contributions: [],
    })

    expect(repartition).toEqual({ lignes: [], axe: null })
  })

  const regions = {
    mediane: null,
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
    const { lignes } = buildRepartition({ ...regions, tri: 'valeur-asc' })

    expect(lignes.map((ligne) => ligne.nom)).toEqual([
      'Auvergne-Rhône-Alpes',
      'Provence-Alpes-Côte d’Azur',
      'Hauts-de-France',
      'Île-de-France',
    ])
  })

  it('trie par nom dans l’ordre alphabétique français', () => {
    const { lignes } = buildRepartition({ ...regions, tri: 'nom' })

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
