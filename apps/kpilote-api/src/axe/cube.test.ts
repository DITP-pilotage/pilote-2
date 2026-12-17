import { type FonctionAgregationAxe } from '@pilote/kpilote-shared/axe'
import { describe, expect, it } from 'vitest'

import {
  buildCube,
  type Combinaison,
  type Cube,
  detailPosition,
  findCombinaison,
  findLastPositionCalculee,
  isCombinaisonLue,
  isFedBy,
  listCombinaisonsFedBy,
  type Position,
} from '@/axe/cube'
import { type ModaliteCalcul } from '@/axe/modalites'

// Ces tests documentent le modèle : deux axes, et des combinaisons écrites « Âge · Contrat ».
//
//   Âge        marginale                    Contrat    marginale
//              ├── Jeunes                              ├── CDI
//              │   ├── 16-17 ans                       └── CDD
//              │   └── 18-25 ans
//              └── Adultes

const AGE = 'age'
const CONTRAT = 'contrat'
const MARGINALE = 'marginale'

const modalite = ({
  nom,
  axeId,
  parent = null,
}: {
  nom: string
  axeId: string
  parent?: string | null
}): ModaliteCalcul => ({ id: nom, publicId: nom, axeId, parentId: parent })

const cubeOf = ({
  age,
  contrat,
}: {
  age: FonctionAgregationAxe
  contrat: FonctionAgregationAxe
}): Cube =>
  buildCube({
    axes: [
      { id: AGE, fonction: age },
      { id: CONTRAT, fonction: contrat },
    ],
    modalites: [
      modalite({ nom: 'Jeunes', axeId: AGE }),
      modalite({ nom: '16-17 ans', axeId: AGE, parent: 'Jeunes' }),
      modalite({ nom: '18-25 ans', axeId: AGE, parent: 'Jeunes' }),
      modalite({ nom: 'Adultes', axeId: AGE }),
      modalite({ nom: 'CDI', axeId: CONTRAT }),
      modalite({ nom: 'CDD', axeId: CONTRAT }),
    ],
  })

// Les deux axes se calculent.
const cubeCalcule = cubeOf({ age: 'SUM', contrat: 'SUM' })
// L'axe Âge est sans calcul : chacun de ses niveaux se saisit.
const cubeAgeSansCalcul = cubeOf({ age: 'NONE', contrat: 'SUM' })

const nameOf = (position: Position): string => position.modalite?.publicId ?? MARGINALE
const labelOf = (combinaison: Combinaison): string => combinaison.positions.map(nameOf).join(' · ')

// Lit « Jeunes · marginale » : la marginale est l'absence de l'axe dans la sélection.
const combinaisonOf = ({ cube, label }: { cube: Cube; label: string }): Combinaison => {
  const [age = MARGINALE, contrat = MARGINALE] = label.split(' · ')
  const selection = new Map<string, string>()
  if (age !== MARGINALE) selection.set(AGE, age)
  if (contrat !== MARGINALE) selection.set(CONTRAT, contrat)
  return findCombinaison({ cube, selection })
}

describe.concurrent('findCombinaison', () => {
  it('prend une position par axe, dans l’ordre de déclaration des axes', () => {
    const selection = new Map([
      [CONTRAT, 'CDI'],
      [AGE, 'Jeunes'],
    ])

    expect(labelOf(findCombinaison({ cube: cubeCalcule, selection }))).toBe('Jeunes · CDI')
  })

  it('met sur sa marginale un axe absent de la sélection', () => {
    const selection = new Map([[AGE, 'Jeunes']])

    expect(labelOf(findCombinaison({ cube: cubeCalcule, selection }))).toBe('Jeunes · marginale')
  })

  it('met tous les axes sur leur marginale sans sélection', () => {
    expect(labelOf(findCombinaison({ cube: cubeCalcule, selection: new Map() }))).toBe(
      'marginale · marginale',
    )
  })

  it('rend une combinaison sans position pour un indicateur sans axe', () => {
    const sansAxe = buildCube({ axes: [], modalites: [] })

    expect(findCombinaison({ cube: sansAxe, selection: new Map() }).positions).toEqual([])
  })

  it('lève une erreur si une modalité est absente du cube', () => {
    const selection = new Map([[CONTRAT, 'Alternance']])

    expect(() => findCombinaison({ cube: cubeCalcule, selection })).toThrow('Alternance')
  })
})

describe.concurrent('isCombinaisonLue', () => {
  it.each([
    { saisie: '16-17 ans · CDI', isLue: true, reason: 'une feuille sur chaque axe' },
    { saisie: 'Jeunes · CDI', isLue: false, reason: 'Jeunes se calcule à partir de ses tranches' },
    { saisie: '16-17 ans · marginale', isLue: false, reason: 'la marginale du contrat se calcule' },
  ])('axes calculés : $saisie → $isLue ($reason)', ({ saisie, isLue }) => {
    expect(isCombinaisonLue(combinaisonOf({ cube: cubeCalcule, label: saisie }))).toBe(isLue)
  })

  it.each([
    { saisie: '16-17 ans · CDI', isLue: true, reason: 'chaque niveau de l’âge se saisit' },
    { saisie: 'Jeunes · CDI', isLue: true, reason: 'chaque niveau de l’âge se saisit' },
    { saisie: 'marginale · CDI', isLue: true, reason: 'marginale de l’âge comprise' },
    { saisie: 'Jeunes · marginale', isLue: false, reason: 'la marginale du contrat se calcule' },
  ])('axe Âge sans calcul : $saisie → $isLue ($reason)', ({ saisie, isLue }) => {
    expect(isCombinaisonLue(combinaisonOf({ cube: cubeAgeSansCalcul, label: saisie }))).toBe(isLue)
  })
})

describe.concurrent('isFedBy', () => {
  it.each([
    { label: '16-17 ans · CDI', isFed: true, reason: 'elle-même' },
    { label: 'Jeunes · CDI', isFed: true, reason: 'Jeunes contient 16-17 ans' },
    { label: 'Jeunes · marginale', isFed: true, reason: 'au-dessus sur les deux axes' },
    { label: '18-25 ans · CDI', isFed: false, reason: 'une autre tranche' },
    { label: 'Adultes · CDI', isFed: false, reason: 'Adultes ne contient pas 16-17 ans' },
    { label: 'Jeunes · CDD', isFed: false, reason: 'un seul axe ne suffit pas' },
  ])('« 16-17 ans · CDI » alimente $label → $isFed ($reason)', ({ label, isFed }) => {
    const saisie = combinaisonOf({ cube: cubeCalcule, label: '16-17 ans · CDI' })

    expect(isFedBy({ combinaison: combinaisonOf({ cube: cubeCalcule, label }), saisie })).toBe(
      isFed,
    )
  })

  it.each([
    { label: '16-17 ans · CDI', isFed: true, reason: 'elle-même' },
    { label: '16-17 ans · marginale', isFed: true, reason: 'le contrat, lui, se calcule' },
    { label: 'Jeunes · CDI', isFed: false, reason: 'Jeunes se lit tel qu’il est saisi' },
    { label: 'marginale · CDI', isFed: false, reason: 'la marginale aussi' },
  ])('axe Âge sans calcul : alimente $label → $isFed ($reason)', ({ label, isFed }) => {
    const saisie = combinaisonOf({ cube: cubeAgeSansCalcul, label: '16-17 ans · CDI' })

    expect(
      isFedBy({ combinaison: combinaisonOf({ cube: cubeAgeSansCalcul, label }), saisie }),
    ).toBe(isFed)
  })
})

describe.concurrent('listCombinaisonsFedBy', () => {
  it('croise les niveaux alimentés de chaque axe : 3 sur l’âge × 2 sur le contrat', () => {
    const saisie = combinaisonOf({ cube: cubeCalcule, label: '16-17 ans · CDI' })

    expect(listCombinaisonsFedBy(saisie).map(labelOf)).toEqual([
      '16-17 ans · CDI',
      '16-17 ans · marginale',
      'Jeunes · CDI',
      'Jeunes · marginale',
      'marginale · CDI',
      'marginale · marginale',
    ])
  })

  it('sur un axe sans calcul, n’alimente que le niveau saisi', () => {
    const saisie = combinaisonOf({ cube: cubeAgeSansCalcul, label: '16-17 ans · CDI' })

    expect(listCombinaisonsFedBy(saisie).map(labelOf)).toEqual([
      '16-17 ans · CDI',
      '16-17 ans · marginale',
    ])
  })
})

describe.concurrent('findLastPositionCalculee', () => {
  const lastOf = (params: { cube: Cube; label: string }) => {
    const position = findLastPositionCalculee(combinaisonOf(params))
    return position && { axe: position.axe.id, position: nameOf(position) }
  }

  it('choisit le dernier axe déclaré quand plusieurs se calculent', () => {
    expect(lastOf({ cube: cubeCalcule, label: 'Jeunes · marginale' })).toEqual({
      axe: CONTRAT,
      position: MARGINALE,
    })
  })

  it('remonte à l’axe précédent quand le dernier est sur une feuille', () => {
    expect(lastOf({ cube: cubeCalcule, label: 'Jeunes · CDI' })).toEqual({
      axe: AGE,
      position: 'Jeunes',
    })
  })

  it('ne rend rien quand chaque axe est sur une feuille : la combinaison est une saisie', () => {
    expect(lastOf({ cube: cubeCalcule, label: '16-17 ans · CDI' })).toBeUndefined()
  })

  it('ne choisit jamais un axe sans calcul', () => {
    expect(lastOf({ cube: cubeAgeSansCalcul, label: 'Jeunes · CDI' })).toBeUndefined()
  })
})

describe.concurrent('detailPosition', () => {
  // Descend d'un niveau l'axe que le moteur choisirait.
  const detailOf = (label: string): string[] => {
    const combinaison = combinaisonOf({ cube: cubeCalcule, label })
    const position = findLastPositionCalculee(combinaison)
    return position ? detailPosition({ combinaison, position }).map(labelOf) : []
  }

  it('remplace la position par chacun de ses enfants, sans toucher aux autres axes', () => {
    expect(detailOf('Jeunes · CDI')).toEqual(['16-17 ans · CDI', '18-25 ans · CDI'])
  })

  it('descend la marginale vers les modalités du premier niveau', () => {
    expect(detailOf('Jeunes · marginale')).toEqual(['Jeunes · CDI', 'Jeunes · CDD'])
  })

  it('ne descend que d’un niveau à la fois', () => {
    expect(detailOf('marginale · CDI')).toEqual(['Jeunes · CDI', 'Adultes · CDI'])
  })
})
