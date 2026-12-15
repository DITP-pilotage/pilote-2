import { useSuspenseQueries } from '@tanstack/react-query'
import { useMemo } from 'react'

import { type FranceGeoJson } from '@/assets/maps/geoJson'
import { CarteFrance } from '@/components/widgets/CarteFrance'
import {
  buildCarteConfianceClasses,
  buildIndividusCategories,
  formatValeurConfiance,
  valeurOfCategorie,
} from '@/components/widgets/carteConfiance'
import { buildCarteFranceBindings, findJoinValue } from '@/components/widgets/carteFranceData'
import { useSelectIndividuOnCarte } from '@/components/widgets/useSelectIndividuOnCarte'
import { readToken } from '@/lib/charts/chartTheme'
import { derniersNiveauxConfianceIndividusQueryOptions } from '@/queries/derniersNiveauxConfiance'
import { referentielIndividusQueryOptions } from '@/queries/referentiels'

export function CarteConfianceWidget({
  indicateurId,
  referentielId,
  mapName,
  geoJson,
  frontieres,
  individuId,
}: {
  indicateurId: string
  referentielId: string
  /** Individu affiché sur la fiche : sa zone est entourée. */
  individuId?: string | undefined
  mapName: string
  geoJson: FranceGeoJson
  frontieres: FranceGeoJson
}) {
  const [{ data: individus }, { data: niveaux }] = useSuspenseQueries({
    queries: [
      referentielIndividusQueryOptions(referentielId),
      derniersNiveauxConfianceIndividusQueryOptions({ indicateurId, referentielId }),
    ],
  })

  const { points, individuIdByJoinValue } = useMemo(() => {
    const valeurs = buildIndividusCategories({ individus, niveaux }).map(
      ({ individu, categorie }) => ({
        individu: individu.id,
        valeur: valeurOfCategorie(categorie),
      }),
    )
    return buildCarteFranceBindings({ individus, valeurs })
  }, [individus, niveaux])
  const handleSelect = useSelectIndividuOnCarte({ referentielId, individuIdByJoinValue })
  const classes = useMemo(() => buildCarteConfianceClasses({ readColor: readToken }), [])
  // Le jaune par défaut se confondrait avec « Appuis nécessaires » : le bleu France, absent
  // des teintes de la carte.
  const selectionColor = useMemo(() => readToken('--color-primary'), [])

  return (
    <CarteFrance
      mapName={mapName}
      geoJson={geoJson}
      frontieres={frontieres}
      points={points}
      classes={classes}
      selectedJoinValue={findJoinValue({ individus, individuId })}
      selectionColor={selectionColor}
      formatValeur={formatValeurConfiance}
      onSelect={handleSelect}
    />
  )
}
