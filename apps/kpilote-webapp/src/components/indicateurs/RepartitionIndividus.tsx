import { type UniteIndicateurApiModel } from '@pilote/kpilote-shared/indicateur'
import { useSuspenseQueries } from '@tanstack/react-query'
import { useState } from 'react'

import { formatNombreIndividus } from '@/components/indicateurs/individusAvecValeur'
import {
  buildRepartition,
  nextTriValeur,
  type RepartitionAxe,
  type RepartitionTri,
} from '@/components/indicateurs/repartitionLignes'
import {
  EnTeteTri,
  RepartitionListe,
  type SensTri,
} from '@/components/indicateurs/RepartitionListe'
import { useSelectIndividu } from '@/components/indicateurs/useSelectIndividu'
import { clsxm } from '@/lib/clsxm'
import { formatNumberFr } from '@/lib/format'
import { indicateurValeursRemarquablesQueryOptions } from '@/queries/indicateurs'
import { referentielIndividusQueryOptions } from '@/queries/referentiels'

const SENS_VALEUR_BY_TRI: Record<RepartitionTri, SensTri | null> = {
  'valeur-desc': 'desc',
  'valeur-asc': 'asc',
  nom: null,
}

const toPercent = (position: number): string => `${position * 100}%`

// Largeur de la colonne des valeurs, en rem : celle du plus long nombre affiché (un
// chiffre tabulaire tient dans 0,56 rem), sans descendre sous celle de son en-tête. Elle
// est calculée plutôt que laissée au contenu : chaque ligne est sa propre grille, et
// l'axe doit avoir la même largeur sur toutes pour que les points se comparent.
const VALEUR_COLUMN_MIN_REM = 3.75
const CHIFFRE_REM = 0.56

const colonnesOf = (valeursAffichees: ReadonlyArray<string>): string => {
  const longest = valeursAffichees.reduce((length, valeur) => Math.max(length, valeur.length), 0)
  const valeurColumnRem = Math.max(VALEUR_COLUMN_MIN_REM, longest * CHIFFRE_REM)
  // Nom, point sur l'axe, valeur.
  return `minmax(0, 36%) minmax(0, 1fr) ${valeurColumnRem}rem`
}

// En-tête de la colonne du milieu : les bornes de l'axe et la médiane, écrites une fois
// pour toutes les lignes.
function AxeEnTete({ axe }: { axe: RepartitionAxe | null }) {
  if (!axe) return <span />
  return (
    <span className="relative flex justify-between gap-2 whitespace-nowrap px-1.25 text-xs font-normal tabular-nums text-text-subtle">
      <span>{formatNumberFr(axe.min)}</span>
      {/* Sur un écran étroit, l'axe n'a pas la place d'un troisième libellé. */}
      {axe.mediane ? (
        <span
          className="absolute top-0 hidden bg-surface px-1 sm:inline"
          style={medianeLabelStyle(axe.mediane.position)}
        >
          médiane {formatNumberFr(axe.mediane.valeur)}
        </span>
      ) : null}
      <span>{formatNumberFr(axe.max)}</span>
    </span>
  )
}

// Le libellé de la médiane se pose sur son repère. L'axe des points a la marge de
// l'en-tête (1,25 pas de chaque côté) : la position se mesure sur la même largeur. Le
// décalage suit la position (0 % à gauche, 100 % à droite) : le libellé reste dans
// l'axe, collé au repère du côté où il y a de la place. Son fond masque une borne
// trop proche plutôt que de s'y superposer.
const medianeLabelStyle = (position: number) => ({
  left: `calc(var(--spacing) * 1.25 + (100% - var(--spacing) * 2.5) * ${position})`,
  transform: `translateX(${-position * 100}%)`,
})

// Un point sur un axe qui va du minimum au maximum observés, avec un repère à la
// médiane. Le point de l'individu affiché est le seul élément en bleu. Décoratif : la
// valeur est écrite à côté.
function PointSurAxe({
  position,
  medianePosition,
  isCurrent,
}: {
  position: number
  medianePosition: number | null
  isCurrent: boolean
}) {
  return (
    <span aria-hidden className="relative mx-1.25 block h-px bg-border">
      {medianePosition === null ? null : (
        <span
          className="absolute -top-1 h-2.25 w-px bg-border-strong"
          style={{ left: toPercent(medianePosition) }}
        />
      )}
      <span
        className={clsxm(
          'absolute -translate-x-1/2 rounded-full',
          isCurrent ? '-top-1 size-2.25 bg-primary' : '-top-0.75 size-1.75 bg-text-subtle',
        )}
        style={{ left: toPercent(position) }}
      />
    </span>
  )
}

export function RepartitionIndividus({
  indicateurId,
  individuId,
  referentielId,
  modalites,
  unite,
  fillHeight,
}: {
  indicateurId: string
  /** Individu affiché sur la fiche : sa ligne est mise en évidence. */
  individuId: string
  referentielId: string
  modalites: ReadonlyArray<string>
  unite: UniteIndicateurApiModel | null
  /** À côté d'une carte : la liste prend sa hauteur. */
  fillHeight: boolean
}) {
  const [{ data: individus }, { data: remarquables }] = useSuspenseQueries({
    queries: [
      referentielIndividusQueryOptions(referentielId),
      indicateurValeursRemarquablesQueryOptions(indicateurId, referentielId, modalites),
    ],
  })
  const valeursReferentiel = remarquables.items.find((item) => item.referentiel === referentielId)
  const [tri, setTri] = useState<RepartitionTri>('valeur-desc')
  const selectIndividu = useSelectIndividu({ referentielId, source: 'list' })
  const { lignes, axe } = buildRepartition({
    individus,
    contributions: valeursReferentiel?.contributions ?? [],
    mediane: valeursReferentiel?.mediane ?? null,
    tri,
  })

  const valeursAffichees = lignes.map((ligne) => formatNumberFr(ligne.valeur))

  // Le nombre d'individus et l'unité s'écrivent une fois, à droite du titre du bloc.
  const nombreIndividus = formatNombreIndividus(lignes.length)
  const hint = unite?.abbreviation
    ? `${nombreIndividus}, en ${unite.abbreviation}`
    : nombreIndividus

  return (
    <RepartitionListe
      fillHeight={fillHeight}
      titre="Répartition par individu"
      hint={hint}
      colonnes={colonnesOf(valeursAffichees)}
      dense
      emptyTitle="Aucune valeur pour ce référentiel."
      individuId={individuId}
      onSelect={selectIndividu}
      enTetes={
        <>
          <EnTeteTri
            actif={tri === 'nom'}
            sens={tri === 'nom' ? 'asc' : null}
            onClick={() => setTri('nom')}
            className="justify-self-start"
          >
            Individu
          </EnTeteTri>
          <AxeEnTete axe={axe} />
          <EnTeteTri
            actif={tri !== 'nom'}
            sens={SENS_VALEUR_BY_TRI[tri]}
            onClick={() => setTri(nextTriValeur(tri))}
            className="justify-self-end"
          >
            Valeur
          </EnTeteTri>
        </>
      }
      lignes={lignes.map((ligne, index) => ({
        individuId: ligne.individuId,
        nom: ligne.nom,
        detail: (
          <>
            <PointSurAxe
              position={ligne.position}
              medianePosition={axe?.mediane?.position ?? null}
              isCurrent={ligne.individuId === individuId}
            />
            <span className="justify-self-end font-medium tabular-nums">
              {valeursAffichees[index]}
            </span>
          </>
        ),
      }))}
    />
  )
}
