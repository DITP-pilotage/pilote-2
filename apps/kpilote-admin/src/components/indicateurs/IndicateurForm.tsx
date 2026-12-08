import { zodResolver } from '@hookform/resolvers/zod'
import { useMemo } from 'react'
import { Controller, FormProvider, useForm } from 'react-hook-form'

import {
  PERIODE_MISE_A_JOUR_LABELS,
  PERIODES_MISE_A_JOUR,
  SENS_SOUHAITE_HINTS,
  SENS_SOUHAITE_LABELS,
  SENS_SOUHAITES,
  UNITE_DUREE_LABELS,
  UNITES_DUREE,
} from '@pilote/kpilote-shared/indicateur'

import { AdminAxes } from '@/components/indicateurs/AdminAxes'
import { AdminReferentiels } from '@/components/indicateurs/AdminReferentiels'
import { AdminResponsables } from '@/components/indicateurs/AdminResponsables'
import { UnitePicker } from '@/components/indicateurs/UnitePicker'
import {
  buildIndicateurFormSchema,
  type IndicateurFormValues,
} from '@/components/indicateurs/indicateurFormSchema'
import { Button } from '@pilote/kpilote-ui/Button'
import { Field } from '@pilote/kpilote-ui/Field'
import { FieldInput } from '@pilote/kpilote-ui/FieldInput'
import { FieldSelect } from '@pilote/kpilote-ui/FieldSelect'
import { FieldTextarea } from '@pilote/kpilote-ui/FieldTextarea'
import { SegmentedField } from '@pilote/kpilote-ui/SegmentedField'
import { useAppConfig } from '@/context/AppConfigContext'

const VISIBILITE_OPTIONS = [
  { value: 'PUBLIC', label: 'Public' },
  { value: 'PRIVE', label: 'Privé' },
] as const

const SENS_SOUHAITE_OPTIONS = SENS_SOUHAITES.map((sens) => ({
  value: sens,
  label: SENS_SOUHAITE_LABELS[sens],
}))

const CIBLE_ATTENDUE_OPTIONS = [
  { value: 'OUI', label: 'Oui' },
  { value: 'NON', label: 'Non' },
] as const

const CIBLE_ATTENDUE_HINTS: Record<(typeof CIBLE_ATTENDUE_OPTIONS)[number]['value'], string> = {
  OUI: 'Un individu sans cible est signalé « cible non renseignée ».',
  NON: "L'absence de cible est normale et n'est pas signalée.",
}

const submitLabel = ({ pending, isProd }: { pending: boolean; isProd: boolean }): string => {
  if (pending) return 'Enregistrement…'
  if (isProd) return '🚨 Enregistrer en Prod'
  return 'Enregistrer'
}

export function IndicateurForm({
  mode,
  initial,
  pending,
  onSubmit,
  onCancel,
}: {
  mode: 'create' | 'edit'
  initial: IndicateurFormValues
  pending: boolean
  onSubmit: (values: IndicateurFormValues) => void
  onCancel: () => void
}) {
  const { isProd } = useAppConfig()
  const schema = useMemo(() => buildIndicateurFormSchema(mode), [mode])
  const form = useForm<IndicateurFormValues>({
    resolver: zodResolver(schema),
    mode: 'onChange',
    defaultValues: initial,
  })

  return (
    <FormProvider {...form}>
      <form onSubmit={(event) => void form.handleSubmit(onSubmit)(event)}>
        <div className="rounded-xl border border-border bg-surface p-6">
          <div className="mb-6 space-y-5">
            <div className="flex flex-wrap items-start gap-4">
              <div className="shrink-0">
                {mode === 'edit' ? (
                  <Field label="Identifiant">
                    <span className="inline-flex h-8 items-center gap-2 rounded-md border border-primary/20 bg-surface-tinted px-2.5 font-mono text-ui text-primary">
                      {initial.id}{' '}
                      <span className="font-sans text-xs text-text-subtle">🔒 non modifiable</span>
                    </span>
                  </Field>
                ) : (
                  <FieldInput
                    label="Identifiant"
                    placeholder="IND-001"
                    className="w-48 font-mono"
                    error={form.formState.errors.id?.message}
                    {...form.register('id')}
                    onChange={(event) =>
                      form.setValue('id', event.target.value.toUpperCase(), {
                        shouldValidate: true,
                        shouldDirty: true,
                      })
                    }
                  />
                )}
              </div>
              <div className="min-w-64 flex-1">
                <FieldInput
                  label="Nom"
                  required
                  error={form.formState.errors.nom?.message}
                  {...form.register('nom')}
                />
              </div>
              <div className="w-64">
                <Controller
                  control={form.control}
                  name="unite"
                  render={({ field }) => (
                    <UnitePicker
                      label="Unité"
                      value={field.value ?? ''}
                      onChange={field.onChange}
                    />
                  )}
                />
              </div>
            </div>

            <div className="flex flex-wrap items-start gap-x-10 gap-y-5">
              <div className="shrink-0">
                <Controller
                  control={form.control}
                  name="visibilite"
                  render={({ field, fieldState }) => (
                    <SegmentedField
                      label="Visibilité"
                      value={field.value}
                      onValueChange={field.onChange}
                      error={fieldState.error?.message}
                      options={VISIBILITE_OPTIONS}
                    />
                  )}
                />
              </div>
              <div className="min-w-64 flex-1">
                <Controller
                  control={form.control}
                  name="sensSouhaite"
                  render={({ field, fieldState }) => (
                    <SegmentedField
                      label="Sens souhaité"
                      value={field.value}
                      onValueChange={field.onChange}
                      error={fieldState.error?.message}
                      options={SENS_SOUHAITE_OPTIONS}
                      description={`${SENS_SOUHAITE_HINTS[field.value]}. Changer le sens ne modifie ni les valeurs d'avancement ni les cibles.`}
                    />
                  )}
                />
              </div>
              <div className="min-w-64 flex-1">
                <Controller
                  control={form.control}
                  name="cibleAttendue"
                  render={({ field, fieldState }) => (
                    <SegmentedField
                      label="Cible attendue"
                      value={field.value ? 'OUI' : 'NON'}
                      onValueChange={(value) => field.onChange(value === 'OUI')}
                      error={fieldState.error?.message}
                      options={CIBLE_ATTENDUE_OPTIONS}
                      description={`${CIBLE_ATTENDUE_HINTS[field.value ? 'OUI' : 'NON']} Les cibles déjà saisies sont conservées.`}
                    />
                  )}
                />
              </div>
            </div>
          </div>

          <div className="mb-6 space-y-5 border-t border-border pt-5">
            <span className="block text-sm font-bold">Métadonnées</span>

            <div className="grid gap-4 sm:grid-cols-2">
              <FieldTextarea label="Description" rows={3} {...form.register('description')} />
              <FieldTextarea
                label="Méthode de calcul"
                rows={3}
                {...form.register('methodeCalcul')}
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <FieldInput
                label="Source des données"
                error={form.formState.errors.sourceDonnees?.message}
                {...form.register('sourceDonnees')}
              />
              <FieldInput
                label="URL de la source"
                type="url"
                placeholder="https://…"
                error={form.formState.errors.sourceUrl?.message}
                {...form.register('sourceUrl')}
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Controller
                control={form.control}
                name="periodeMiseAJour"
                render={({ field, fieldState }) => (
                  <FieldSelect
                    label="Période de mise à jour"
                    value={field.value ?? ''}
                    onValueChange={field.onChange}
                    onBlur={field.onBlur}
                    error={fieldState.error?.message}
                    options={[
                      { value: '', label: 'Non renseignée' },
                      ...PERIODES_MISE_A_JOUR.map((periode) => ({
                        value: periode,
                        label: PERIODE_MISE_A_JOUR_LABELS[periode],
                      })),
                    ]}
                  />
                )}
              />
              <FieldInput
                label="Jour de mise à jour"
                type="number"
                min={1}
                max={31}
                placeholder="1–31"
                error={form.formState.errors.jourMiseAJour?.message}
                {...form.register('jourMiseAJour')}
              />
              <FieldInput
                label="Délai de mise à disposition"
                type="number"
                min={1}
                placeholder="ex. 6"
                error={form.formState.errors.delaiNombre?.message}
                {...form.register('delaiNombre')}
              />
              <Controller
                control={form.control}
                name="delaiUnite"
                render={({ field, fieldState }) => (
                  <FieldSelect
                    label="Unité du délai"
                    value={field.value ?? ''}
                    onValueChange={field.onChange}
                    onBlur={field.onBlur}
                    error={fieldState.error?.message}
                    options={[
                      { value: '', label: 'Aucune' },
                      ...UNITES_DUREE.map((unite) => ({
                        value: unite,
                        label: UNITE_DUREE_LABELS[unite],
                      })),
                    ]}
                  />
                )}
              />
            </div>
          </div>

          <AdminReferentiels />

          <AdminAxes />

          <AdminResponsables />
        </div>

        <div className="mt-5 flex justify-end gap-3">
          <Button variant="secondary" type="button" onClick={onCancel}>
            Annuler
          </Button>
          <Button
            type="submit"
            disabled={!form.formState.isValid || pending}
            className={isProd ? 'bg-red-marianne hover:bg-red-marianne' : undefined}
          >
            {submitLabel({ pending, isProd })}
          </Button>
        </div>
      </form>
    </FormProvider>
  )
}
