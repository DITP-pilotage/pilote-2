import { type SensSouhaite, type UniteIndicateurApiModel } from '@pilote/kpilote-shared/indicateur'
import { useSuspenseQuery } from '@tanstack/react-query'
import { Suspense, useState } from 'react'

import { SectionCommentaire } from '@/components/commentaires/SectionCommentaire'
import { RouteLoading } from '@/components/RouteLoading'
import { IndicateurCommentaireConfigProvider } from '@/components/indicateurs/commentaires/IndicateurCommentaireConfigProvider'
import { IndicateurSynthesePanel } from '@/components/indicateurs/IndicateurSynthesePanel'
import { IndicateurValeursChart } from '@/components/indicateurs/IndicateurValeursChart'
import { IndicateurValeursDecomposeesChart } from '@/components/indicateurs/IndicateurValeursDecomposeesChart'
import { IndicateurRepartition } from '@/components/indicateurs/IndicateurRepartition'
import {
  countIndividusAvecValeur,
  formatNombreIndividus,
} from '@/components/indicateurs/individusAvecValeur'
import { indicateurValeursRemarquablesQueryOptions } from '@/queries/indicateurs'
import { buildDecomposition } from '@/lib/axes/decomposition'
import { type AxeWithModalites, type SelectionModalites } from '@/lib/axes/selection'
import { Checkbox } from '@pilote/kpilote-ui/Checkbox'
import { FieldSelect } from '@pilote/kpilote-ui/FieldSelect'
import { Section } from '@pilote/kpilote-ui/Section'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@pilote/kpilote-ui/Tabs'
import { Heading, Text } from '@pilote/kpilote-ui/Typography'

import {
  INDICATEUR_SECTION_IDS,
  type IndicateurSousOnglet,
} from '@/components/indicateurs/indicateurSections'

const NO_DECOMPOSITION = ''

function EvolutionChart({
  indicateurId,
  individuId,
  unite,
  modalites,
  legend,
  axes,
  selection,
  decomposer,
  onDecomposerChange,
}: {
  indicateurId: string
  individuId: string
  unite: UniteIndicateurApiModel | null
  modalites: ReadonlyArray<string>
  legend: string | null
  axes: ReadonlyArray<AxeWithModalites>
  selection: SelectionModalites
  decomposer: string | undefined
  onDecomposerChange: (axeId: string | undefined) => void
}) {
  const [showEnsemble, setShowEnsemble] = useState(true)
  const chart = (
    <IndicateurValeursChart
      indicateurId={indicateurId}
      individuId={individuId}
      unite={unite}
      modalites={modalites}
      legend={legend}
    />
  )
  if (axes.length === 0) return chart

  const axe = axes.find((candidate) => candidate.id === decomposer)
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-6">
        <div className="w-full max-w-xs">
          <FieldSelect
            label="Décomposer par"
            value={axe?.id ?? NO_DECOMPOSITION}
            onValueChange={(value) =>
              onDecomposerChange(value === NO_DECOMPOSITION ? undefined : value)
            }
            options={[
              { value: NO_DECOMPOSITION, label: 'Aucun axe' },
              ...axes.map((candidate) => ({ value: candidate.id, label: candidate.nom })),
            ]}
          />
        </div>
        {axe ? (
          <Checkbox
            className="pb-2.5"
            checked={showEnsemble}
            onCheckedChange={setShowEnsemble}
            label="Afficher l'ensemble"
          />
        ) : null}
      </div>
      <Suspense fallback={<RouteLoading message="Chargement du graphique…" />}>
        {axe ? (
          <IndicateurValeursDecomposeesChart
            indicateurId={indicateurId}
            individuId={individuId}
            unite={unite}
            modalites={modalites}
            legend={legend ?? 'Ensemble'}
            showEnsemble={showEnsemble}
            decomposition={buildDecomposition({ axes, selection, axeId: axe.id })}
            axeNom={axe.nom}
          />
        ) : (
          chart
        )}
      </Suspense>
    </div>
  )
}

export function IndicateurResultatsTab({
  indicateurId,
  individuId,
  referentielId,
  unite,
  sensSouhaite,
  referentielNom,
  modalites,
  legend,
  axes,
  selection,
  decomposer,
  onDecomposerChange,
  sousOnglet,
  onSousOngletChange,
}: {
  indicateurId: string
  individuId: string
  referentielId: string
  unite: UniteIndicateurApiModel | null
  sensSouhaite: SensSouhaite
  referentielNom: string | null
  modalites: ReadonlyArray<string>
  /** Indicateur à axes : la sélection en clair (« Ensemble », « Orange »…). */
  legend: string | null
  /** Vide pour un indicateur sans axe : graphique simple, sans « Décomposer par ». */
  axes: ReadonlyArray<AxeWithModalites>
  selection: SelectionModalites
  /** Axe selon lequel décomposer le graphique ; ignoré s'il n'est pas déclaré. */
  decomposer: string | undefined
  onDecomposerChange: (axeId: string | undefined) => void
  sousOnglet: IndicateurSousOnglet
  onSousOngletChange: (sousOnglet: IndicateurSousOnglet) => void
}) {
  const { data: remarquables } = useSuspenseQuery(
    indicateurValeursRemarquablesQueryOptions(indicateurId, referentielId, modalites),
  )
  const nombreIndividus = countIndividusAvecValeur({ remarquables, referentielId })

  return (
    <div className="space-y-8">
      <IndicateurSynthesePanel
        indicateurId={indicateurId}
        referentielId={referentielId}
        individuId={individuId}
        unite={unite}
        sensSouhaite={sensSouhaite}
        referentielNom={referentielNom}
        modalites={modalites}
        legend={legend}
      />

      <Tabs
        value={sousOnglet}
        onValueChange={(valeur) => onSousOngletChange(valeur as IndicateurSousOnglet)}
      >
        <TabsList>
          <TabsTrigger value="evolution" className="text-xs">
            Évolution et répartition
          </TabsTrigger>
          <TabsTrigger value="commentaires" className="text-xs">
            Commentaires
          </TabsTrigger>
        </TabsList>

        <TabsContent value="evolution">
          <div className="space-y-10">
            {nombreIndividus > 0 ? (
              <Text tone="muted">Répartition de {formatNombreIndividus(nombreIndividus)}.</Text>
            ) : null}
            {/* Données (referentiel, individus, valeurs remarquables) déjà
                préfetchées par le loader de la route, et la carte est un import
                statique : aucune suspension ici, donc pas de boundary. */}
            <IndicateurRepartition
              indicateurId={indicateurId}
              referentielId={referentielId}
              modalites={modalites}
              unite={unite}
            />
            <div className="space-y-4">
              <Heading as="h3" size="md">
                Évolution de la valeur
              </Heading>
              <EvolutionChart
                indicateurId={indicateurId}
                individuId={individuId}
                unite={unite}
                modalites={modalites}
                legend={legend}
                axes={axes}
                selection={selection}
                decomposer={decomposer}
                onDecomposerChange={onDecomposerChange}
              />
            </div>
          </div>
        </TabsContent>

        <TabsContent value="commentaires">
          <div className="space-y-10">
            <Section
              id={INDICATEUR_SECTION_IDS.confiance}
              tone="plain"
              title="Niveaux de confiance"
            >
              <IndicateurCommentaireConfigProvider
                indicateurId={indicateurId}
                individuId={individuId}
              >
                <Suspense fallback={<RouteLoading message="Chargement des commentaires…" />}>
                  <SectionCommentaire type="CONFIANCE" />
                </Suspense>
              </IndicateurCommentaireConfigProvider>
            </Section>

            <Section id={INDICATEUR_SECTION_IDS.commentaires} tone="plain" title="Commentaires">
              <IndicateurCommentaireConfigProvider
                indicateurId={indicateurId}
                individuId={individuId}
              >
                <Suspense fallback={<RouteLoading message="Chargement des commentaires…" />}>
                  <SectionCommentaire type="DEFAUT" />
                </Suspense>
              </IndicateurCommentaireConfigProvider>
            </Section>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  )
}
