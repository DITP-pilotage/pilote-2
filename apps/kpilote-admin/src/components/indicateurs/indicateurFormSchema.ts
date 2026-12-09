import { z } from 'zod'

import type { IndicateurApiModel, UpsertIndicateurBody } from '@pilote/kpilote-shared/indicateur'
import {
  cibleAttendueSchema,
  configurationIndicateurReferentielSchema,
  declarationAxeIndicateurSchema,
  indicateurSourceUrlSchema,
  indicateurVisibiliteSchema,
  periodeMiseAJourSchema,
  sensSouhaiteSchema,
  uniteDureeSchema,
  uniteIndicateurCodeSchema,
} from '@pilote/kpilote-shared/indicateur'

import { emptyToNull } from '@pilote/kpilote-shared/texte'

// Schéma du formulaire (valeurs saisies, toutes en chaînes natives). La
// conversion vers le body PUT — `'' → null`, `jour → number` — est faite par
// `toUpsertBody`. La validation de `id` dépend du mode (create : identifiant
// requis et formaté ; edit : verrouillé, donc non validé).
export const buildIndicateurFormSchema = (mode: 'create' | 'edit') =>
  z
    .object({
      id:
        mode === 'create' ? z.string().regex(/^IND-\d+$/, 'Format attendu : IND-001') : z.string(),
      nom: z.string().trim().min(1, 'Le nom est requis'),
      visibilite: indicateurVisibiliteSchema,
      unite: z.union([z.literal(''), uniteIndicateurCodeSchema]),
      sensSouhaite: sensSouhaiteSchema,
      cibleAttendue: cibleAttendueSchema,
      description: z.string(),
      methodeCalcul: z.string(),
      sourceDonnees: z.string(),
      sourceUrl: z.union([z.literal(''), indicateurSourceUrlSchema]),
      periodeMiseAJour: z.union([z.literal(''), periodeMiseAJourSchema]),
      jourMiseAJour: z
        .string()
        .refine(
          (value) =>
            value === '' || (/^\d+$/.test(value) && Number(value) >= 1 && Number(value) <= 31),
          'Entier entre 1 et 31',
        ),
      delaiNombre: z
        .string()
        .refine(
          (value) => value === '' || (/^\d+$/.test(value) && Number(value) >= 1),
          'Entier ≥ 1',
        ),
      delaiUnite: z.union([z.literal(''), uniteDureeSchema]),
      referentiels: z.array(configurationIndicateurReferentielSchema),
      axes: z.array(declarationAxeIndicateurSchema),
      responsables: z.array(
        z.object({
          id: z.string(),
          nom: z.string(),
          prenom: z.string(),
          email: z.string(),
        }),
      ),
    })
    // Le délai (nombre + unité) est optionnel, mais indissociable : les deux
    // champs doivent être remplis ensemble, sinon `toUpsertBody` effacerait
    // silencieusement la saisie. On pose l'erreur sur le champ manquant.
    .superRefine((values, ctx) => {
      const nombreRempli = values.delaiNombre !== ''
      const uniteRemplie = values.delaiUnite !== ''
      if (nombreRempli !== uniteRemplie) {
        ctx.addIssue({
          code: 'custom',
          message: 'Renseignez le nombre et l’unité, ou laissez les deux vides',
          path: [nombreRempli ? 'delaiUnite' : 'delaiNombre'],
        })
      }
    })

export type IndicateurFormValues = z.infer<ReturnType<typeof buildIndicateurFormSchema>>

export function buildInitialValues(indicateur?: IndicateurApiModel): IndicateurFormValues {
  return {
    id: indicateur?.id ?? '',
    nom: indicateur?.nom ?? '',
    visibilite: indicateur?.visibilite ?? 'PUBLIC',
    unite: indicateur?.unite?.code ?? '',
    sensSouhaite: indicateur?.sensSouhaite ?? 'HAUSSE',
    cibleAttendue: indicateur?.cibleAttendue ?? true,
    description: indicateur?.description ?? '',
    methodeCalcul: indicateur?.methodeCalcul ?? '',
    sourceDonnees: indicateur?.sourceDonnees ?? '',
    sourceUrl: indicateur?.sourceUrl ?? '',
    periodeMiseAJour: indicateur?.periodeMiseAJour ?? '',
    jourMiseAJour: indicateur?.jourMiseAJour != null ? String(indicateur.jourMiseAJour) : '',
    delaiNombre:
      indicateur?.delaiMiseADisposition != null
        ? String(indicateur.delaiMiseADisposition.nombre)
        : '',
    delaiUnite: indicateur?.delaiMiseADisposition?.unite ?? '',
    referentiels: indicateur?.referentiels ?? [],
    axes: indicateur?.axes.map((axe) => ({ id: axe.id, fonction: axe.fonction })) ?? [],
    responsables:
      indicateur?.responsables.map((responsable) => ({
        id: responsable.id,
        nom: responsable.nom,
        prenom: responsable.prenom,
        email: responsable.email,
      })) ?? [],
  }
}

// Mappe les valeurs du formulaire vers le body PUT. Les 6 métadonnées sont
// toujours envoyées (chaîne vide → null = « effacer ») : ce que montre le
// formulaire est ce qui est persisté.
export function toUpsertBody(values: IndicateurFormValues): UpsertIndicateurBody {
  return {
    nom: values.nom,
    visibilite: values.visibilite,
    unite: values.unite === '' ? null : values.unite,
    sensSouhaite: values.sensSouhaite,
    cibleAttendue: values.cibleAttendue,
    description: emptyToNull(values.description),
    methodeCalcul: emptyToNull(values.methodeCalcul),
    sourceDonnees: emptyToNull(values.sourceDonnees),
    sourceUrl: emptyToNull(values.sourceUrl),
    periodeMiseAJour: values.periodeMiseAJour === '' ? null : values.periodeMiseAJour,
    jourMiseAJour: values.jourMiseAJour === '' ? null : Number(values.jourMiseAJour),
    delaiMiseADisposition:
      values.delaiUnite === '' || values.delaiNombre === ''
        ? null
        : { nombre: Number(values.delaiNombre), unite: values.delaiUnite },
    referentiels: values.referentiels,
    axes: values.axes,
    responsables: values.responsables.map((responsable) => responsable.id),
  }
}
