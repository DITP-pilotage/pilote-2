import { describe, expect, it } from 'vitest'

import { loadResolveObjectifContext } from '@/objectifIndicateurIndividu/loadResolveObjectifContext'
import { fixtures } from '@/test/fixtures'
import { integrationTest } from '@/test/integrationTest'
import { buildTauxProgressionPoints } from '@/valeurAvancement/computeTauxProgressionPoints'

describe.concurrent('buildTauxProgressionPoints', () => {
  it(
    'refuse de calculer un taux à la baisse sans valeur initiale chargée',
    integrationTest(async () => {
      const indicateur = await fixtures.indicateur({ sensSouhaite: 'BAISSE' })
      const { ctx: objectifCtx } = await loadResolveObjectifContext({
        indicateurId: indicateur.id,
        individusCibles: [],
        dateTrunc: 'month',
      })

      // Un taux vide se lirait « non calculable » : mieux vaut une erreur qu'un
      // taux à la baisse vide sans raison.
      expect(() =>
        buildTauxProgressionPoints({
          individusCibles: [],
          serieOf: () => [],
          firstPointByIndividu: null,
          objectifCtx,
          sensSouhaite: 'BAISSE',
        }),
      ).toThrow('Valeur initiale non chargée')
    }),
  )
})
