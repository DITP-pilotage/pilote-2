import type { useNavigate } from '@tanstack/react-router'
import { BarChart2, FileText, Info, MessageSquare, ShieldCheck, Upload } from 'lucide-react'

import type { ImportTarget } from '@/components/import-valeurs/useImportModal'
import {
  type IndicateurSection,
  type IndicateurSousOnglet,
  INDICATEUR_SECTION_IDS,
} from '@/components/indicateurs/indicateurSections'
import type { CommandAction } from '@/lib/commands/types'

type BuildActionsContext = {
  navigate: ReturnType<typeof useNavigate>
  close: () => void
  openImport?: (target: ImportTarget) => void
  canImport?: (indicateurId: string) => boolean
}

/**
 * Actions de navigation proposées sur un indicateur dans la command palette.
 * Couvrent les deux onglets primaires (Résultats, Métadonnées), les deux sous-onglets
 * de Résultats (Évolution et répartition, Commentaires) et, dans Commentaires, les
 * sections Niveaux de confiance et Commentaires.
 */
export function buildIndicateurActions(
  indicateur: { id: string; nom: string },
  { navigate, close, openImport, canImport }: BuildActionsContext,
): CommandAction[] {
  const goTo =
    (
      onglet: 'resultats' | 'metadonnees',
      cible?: { sousOnglet: IndicateurSousOnglet; section?: IndicateurSection },
    ) =>
    () => {
      void navigate({
        to: '/indicateurs/$id',
        params: { id: indicateur.id },
        search: (prev) => ({
          individu: prev.individu,
          referentiel: prev.referentiel,
          onglet,
          ...(cible ? { sousOnglet: cible.sousOnglet } : {}),
        }),
        ...(cible?.section ? { hash: INDICATEUR_SECTION_IDS[cible.section] } : {}),
      })
      close()
    }

  const actions: CommandAction[] = [
    {
      id: `indicateur:${indicateur.id}:fiche`,
      label: 'Voir la fiche',
      icon: FileText,
      keywords: ['résultats', 'ouvrir'],
      run: goTo('resultats'),
    },
    {
      id: `indicateur:${indicateur.id}:confiance`,
      label: 'Voir le niveau de confiance',
      icon: ShieldCheck,
      run: goTo('resultats', { sousOnglet: 'commentaires', section: 'confiance' }),
    },
    {
      id: `indicateur:${indicateur.id}:evolution`,
      label: "Voir l'évolution et répartition",
      icon: BarChart2,
      run: goTo('resultats', { sousOnglet: 'evolution' }),
    },
    {
      id: `indicateur:${indicateur.id}:commentaires`,
      label: 'Voir les commentaires',
      icon: MessageSquare,
      run: goTo('resultats', { sousOnglet: 'commentaires', section: 'commentaires' }),
    },
    {
      id: `indicateur:${indicateur.id}:metadonnees`,
      label: 'Voir les métadonnées',
      icon: Info,
      run: goTo('metadonnees'),
    },
  ]

  if (openImport && canImport?.(indicateur.id)) {
    actions.push({
      id: `indicateur:${indicateur.id}:import`,
      label: 'Importer des valeurs',
      icon: Upload,
      keywords: ['import', 'csv', 'excel', 'charger'],
      run: () => {
        openImport({
          indicateur: { id: indicateur.id, nom: indicateur.nom },
          onSuccess: () => {
            void navigate({
              to: '/indicateurs/$id',
              params: { id: indicateur.id },
              search: (prev) => ({
                individu: prev.individu,
                referentiel: prev.referentiel,
                onglet: 'resultats',
              }),
            })
          },
        })
        close()
      },
    })
  }

  return actions
}
