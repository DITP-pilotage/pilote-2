import { type SensSouhaite, type UniteIndicateurApiModel } from '@pilote/kpilote-shared/indicateur'
import { Suspense, useState } from 'react'

import { RouteLoading } from '@/components/RouteLoading'
import { IndicateurConfianceRepartition } from '@/components/indicateurs/IndicateurConfianceRepartition'
import { IndicateurHistorique } from '@/components/indicateurs/commentaires/IndicateurHistorique'
import { IndicateurCommentaireConfigProvider } from '@/components/indicateurs/commentaires/IndicateurCommentaireConfigProvider'
import { CommentaireFocusProvider } from '@/components/indicateurs/commentaires/CommentaireFocusProvider'
import { CommentaireModalProvider } from '@/components/indicateurs/commentaires/CommentaireModalProvider'
import { NiveauConfianceModalProvider } from '@/components/indicateurs/commentaires/NiveauConfianceModalProvider'
import { IndicateurSynthesePanel } from '@/components/indicateurs/IndicateurSynthesePanel'
import { IndicateurValeursChart } from '@/components/indicateurs/IndicateurValeursChart'
import { IndicateurValeursDecomposeesChart } from '@/components/indicateurs/IndicateurValeursDecomposeesChart'
import { IndicateurRepartition } from '@/components/indicateurs/IndicateurRepartition'
import { buildDecomposition } from '@/lib/axes/decomposition'
import { type AxeWithModalites, type SelectionModalites } from '@/lib/axes/selection'
import { Card } from '@pilote/kpilote-ui/Card'
import { Checkbox } from '@pilote/kpilote-ui/Checkbox'
import { FieldSelect } from '@pilote/kpilote-ui/FieldSelect'
import { Section } from '@pilote/kpilote-ui/Section'

import { INDICATEUR_SECTION_IDS } from '@/components/indicateurs/indicateurSections'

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
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-5">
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
            className="pb-2"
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
  cibleAttendue,
  referentielNom,
  modalites,
  legend,
  axes,
  selection,
  decomposer,
  onDecomposerChange,
}: {
  indicateurId: string
  individuId: string
  referentielId: string
  unite: UniteIndicateurApiModel | null
  sensSouhaite: SensSouhaite
  cibleAttendue: boolean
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
}) {
  return (
    // Les sections se séparent par l'espace et leur titre ; un cadre signale un objet
    // (la synthèse, une carte, un tableau, un graphique), pas une zone de la page.
    <IndicateurCommentaireConfigProvider indicateurId={indicateurId} individuId={individuId}>
      <NiveauConfianceModalProvider referentielId={referentielId} individuId={individuId}>
        <CommentaireModalProvider referentielId={referentielId} individuId={individuId}>
          <CommentaireFocusProvider>
            <div className="space-y-10">
              <IndicateurSynthesePanel
                indicateurId={indicateurId}
                referentielId={referentielId}
                individuId={individuId}
                unite={unite}
                sensSouhaite={sensSouhaite}
                cibleAttendue={cibleAttendue}
                referentielNom={referentielNom}
                modalites={modalites}
                legend={legend}
              />

              <Section
                id={INDICATEUR_SECTION_IDS.evolution}
                tone="plain"
                title="Évolution et répartition"
              >
                <div className="space-y-3.5">
                  {/* Données (referentiel, individus, valeurs remarquables) déjà
              préfetchées par le loader de la route, et la carte est un import
              statique : aucune suspension ici, donc pas de boundary. */}
                  <IndicateurRepartition
                    indicateurId={indicateurId}
                    individuId={individuId}
                    referentielId={referentielId}
                    modalites={modalites}
                    unite={unite}
                  />
                  <Card title="Évolution de la valeur" className="min-w-0 pb-2">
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
                  </Card>
                </div>
              </Section>

              <Suspense fallback={<RouteLoading message="Chargement des niveaux de confiance…" />}>
                <IndicateurConfianceRepartition
                  id={INDICATEUR_SECTION_IDS.confiance}
                  indicateurId={indicateurId}
                  referentielId={referentielId}
                  individuId={individuId}
                />
              </Suspense>

              <Suspense fallback={<RouteLoading message="Chargement des commentaires…" />}>
                <IndicateurHistorique
                  id={INDICATEUR_SECTION_IDS.commentaires}
                  referentielId={referentielId}
                  individuId={individuId}
                />
              </Suspense>
            </div>
          </CommentaireFocusProvider>
        </CommentaireModalProvider>
      </NiveauConfianceModalProvider>
    </IndicateurCommentaireConfigProvider>
  )
}
