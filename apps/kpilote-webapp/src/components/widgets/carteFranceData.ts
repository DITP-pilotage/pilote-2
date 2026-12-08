import { type IndividuApiModel } from '@pilote/kpilote-shared/individu'

import { type CartePoint } from '@/components/widgets/CarteFrance'
import { type CodeInseeMetadata, parseCodeInseeMetadata } from '@/components/widgets/metadata'

type IndividuBindable = {
  individu: IndividuApiModel
  metadata: CodeInseeMetadata
  valeur: number
}

export type CarteFranceBindings = {
  points: ReadonlyArray<CartePoint>
  individuIdByJoinValue: ReadonlyMap<string, string>
}

const bindIndividu = (
  individu: IndividuApiModel,
  valeurParIndividu: ReadonlyMap<string, number>,
): IndividuBindable | null => {
  const metadata = parseCodeInseeMetadata(individu.metadata)
  if (!metadata) return null
  const valeur = valeurParIndividu.get(individu.id)
  if (valeur === undefined) return null
  return { individu, metadata, valeur }
}

// La valeur d'un individu colore sa zone : une mesure, ou le rang d'une catégorie.
export type CarteValeur = { individu: string; valeur: number }

export const buildCarteFranceBindings = ({
  individus,
  valeurs,
}: {
  individus: ReadonlyArray<IndividuApiModel>
  valeurs: ReadonlyArray<CarteValeur>
}): CarteFranceBindings => {
  const valeurParIndividu = new Map(
    valeurs.map((carteValeur) => [carteValeur.individu, carteValeur.valeur]),
  )

  const bindables = individus
    .map((individu) => bindIndividu(individu, valeurParIndividu))
    .filter((b): b is IndividuBindable => b !== null)

  return {
    points: bindables.map(({ metadata, valeur, individu }) => ({
      joinValue: metadata.codeInsee,
      valeur,
      nom: individu.nom,
    })),
    individuIdByJoinValue: new Map(
      bindables.map(({ metadata, individu }) => [metadata.codeInsee, individu.id]),
    ),
  }
}

// La zone d'un individu sur la carte, qu'il ait une valeur ou non. Null quand il n'est
// pas de ce référentiel ou n'a pas de code INSEE : rien à entourer.
export const findJoinValue = ({
  individus,
  individuId,
}: {
  individus: ReadonlyArray<IndividuApiModel>
  individuId: string | undefined
}): string | null => {
  const individu = individus.find((candidate) => candidate.id === individuId)
  if (!individu) return null
  return parseCodeInseeMetadata(individu.metadata)?.codeInsee ?? null
}
