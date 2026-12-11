import { uuidv7 } from 'uuidv7'

import { combinaisonKey, getEmptyCombinaisonId } from '@/axe/combinaison'
import { env } from '@/env'
import { hashApiKey } from '@/framework/auth/apiKey'
import { db } from '@/framework/persistence/dbStore'
import { Prisma } from '@/generated/prisma/client'
import {
  testApiKeyRawKey,
  testEmail,
  testIndicateurId,
  testIndividuId,
  testCollectionId,
  testReferentielId,
  testWidgetId,
  testAxeId,
  testModaliteId,
  testFeatureKey,
} from '@/test/randomIds'
import {
  type ApiKeyModel,
  type AxeModel,
  type CombinaisonModel,
  type ContactUtileModel,
  type IndicateurAxeModel,
  type IndicateurModel,
  type IndicateurPermissionModel,
  type IndicateurReferentielModel,
  type IndividuModel,
  type ModaliteModel,
  type NiveauAxeModel,
  type ObjectifIndicateurIndividuModel,
  type OrganismeModel,
  type CollectionContactUtileModel,
  type CollectionModel,
  type CollectionPermissionModel,
  type IndicateurEpingleModel,
  type IndicateurResponsableModel,
  type CollectionResponsableModel,
  type ReferentielModel,
  type ReferentielWidgetModel,
  type RelationModel,
  type FeatureModel,
  type UtilisateurModel,
  type ValeurAvancementModel,
  type WidgetModel,
} from '@/generated/prisma/models'
import {
  ApiKeyRole,
  CollectionPermissionAction,
  IndicateurPermissionAction,
  ProviderType,
  Visibilite,
  type FeatureEtat,
  type FonctionAgregation,
  type FonctionAgregationAxe,
  type IndiceConfiance,
  type PeriodeMiseAJour,
  type SensSouhaite,
  type UniteDuree,
  type UniteIndicateur,
} from '@/generated/prisma/enums'

// --- Indicateur --------------------------------------------------------------

type IndicateurOverrides = Partial<{
  id: string
  publicId: string
  nom: string
  visibilite: Visibilite
  unite: UniteIndicateur | null
  sensSouhaite: SensSouhaite
  cibleAttendue: boolean
  description: string | null
  methodeCalcul: string | null
  sourceDonnees: string | null
  sourceUrl: string | null
  periodeMiseAJour: PeriodeMiseAJour | null
  jourMiseAJour: number | null
  delaiMiseADispositionNombre: number | null
  delaiMiseADispositionUnite: UniteDuree | null
}>

const upsertIndicateur = async (o: IndicateurOverrides = {}) => {
  const create = {
    id: uuidv7(),
    publicId: testIndicateurId(),
    nom: 'Indicateur de test',
    visibilite: Visibilite.PRIVE,
    ...o,
  }
  const { id: _id, publicId: _pub, ...update } = o
  if (Object.keys(update).length === 0) {
    const existing = await db().indicateur.findUnique({ where: { publicId: create.publicId } })
    if (existing) return existing
  }
  return db().indicateur.upsert({
    where: { publicId: create.publicId },
    update,
    create,
  })
}

function indicateur(): Promise<IndicateurModel>
function indicateur(override: IndicateurOverrides): Promise<IndicateurModel>
function indicateur(
  o1: IndicateurOverrides,
  o2: IndicateurOverrides,
  ...rest: IndicateurOverrides[]
): Promise<IndicateurModel[]>
async function indicateur(
  ...overrides: IndicateurOverrides[]
): Promise<IndicateurModel | IndicateurModel[]> {
  if (overrides.length <= 1) return upsertIndicateur(overrides[0])
  const results: IndicateurModel[] = []
  for (const o of overrides) results.push(await upsertIndicateur(o))
  return results
}

// --- Référentiel -------------------------------------------------------------

type ReferentielOverrides = Partial<{
  id: string
  publicId: string
  nom: string
  description: string | null
}>

const upsertReferentiel = async (o: ReferentielOverrides = {}) => {
  const create = {
    id: uuidv7(),
    publicId: testReferentielId(),
    nom: 'Référentiel de test',
    description: null,
    ...o,
  }
  const { id: _id, publicId: _pub, ...update } = o
  if (Object.keys(update).length === 0) {
    const existing = await db().referentiel.findUnique({ where: { publicId: create.publicId } })
    if (existing) return existing
  }
  return db().referentiel.upsert({
    where: { publicId: create.publicId },
    update,
    create,
  })
}

function referentiel(): Promise<ReferentielModel>
function referentiel(override: ReferentielOverrides): Promise<ReferentielModel>
function referentiel(
  o1: ReferentielOverrides,
  o2: ReferentielOverrides,
  ...rest: ReferentielOverrides[]
): Promise<ReferentielModel[]>
async function referentiel(
  ...overrides: ReferentielOverrides[]
): Promise<ReferentielModel | ReferentielModel[]> {
  if (overrides.length <= 1) return upsertReferentiel(overrides[0])
  const results: ReferentielModel[] = []
  for (const o of overrides) results.push(await upsertReferentiel(o))
  return results
}

// --- Individu ----------------------------------------------------------------

type IndividuOverrides = Partial<{
  id: string
  publicId: string
  nom: string
  metadata: Record<string, unknown> | null
  referentiel: ReferentielOverrides
}>

const upsertIndividu = async (o: IndividuOverrides = {}) => {
  const publicId = o.publicId ?? testIndividuId()
  const existing = await db().individu.findUnique({ where: { publicId } })

  // Pas d'override referentiel et l'individu existe : on touche pas au rattachement.
  if (existing && !o.referentiel) {
    const { id: _id, publicId: _pub, referentiel: _ref, metadata: _meta, ...rest } = o
    const update = { ...rest, ...toMetadataData(o.metadata) }
    if (Object.keys(update).length === 0) return existing
    return db().individu.update({ where: { id: existing.id }, data: update })
  }

  const referentielRow = await upsertReferentiel(o.referentiel)
  const { id: _id, publicId: _pub, referentiel: _ref, metadata: _meta, ...rest } = o
  const update = { ...rest, referentielId: referentielRow.id, ...toMetadataData(o.metadata) }
  return db().individu.upsert({
    where: { publicId },
    update,
    create: {
      id: o.id ?? uuidv7(),
      publicId,
      nom: o.nom ?? 'Individu de test',
      referentielId: referentielRow.id,
      ...toMetadataData(o.metadata),
    },
  })
}

const toMetadataData = (
  metadata: Record<string, unknown> | null | undefined,
): { metadata: Prisma.InputJsonValue | typeof Prisma.DbNull } | Record<string, never> => {
  if (metadata === undefined) return {}
  if (metadata === null) return { metadata: Prisma.DbNull }
  return { metadata: metadata as Prisma.InputJsonValue }
}

function individu(): Promise<IndividuModel>
function individu(override: IndividuOverrides): Promise<IndividuModel>
function individu(
  o1: IndividuOverrides,
  o2: IndividuOverrides,
  ...rest: IndividuOverrides[]
): Promise<IndividuModel[]>
async function individu(
  ...overrides: IndividuOverrides[]
): Promise<IndividuModel | IndividuModel[]> {
  if (overrides.length <= 1) return upsertIndividu(overrides[0])
  const results: IndividuModel[] = []
  for (const o of overrides) results.push(await upsertIndividu(o))
  return results
}

// --- Widget ------------------------------------------------------------------

type WidgetOverrides = Partial<{
  id: string
  publicId: string
  type: string
  nom: string
  joinKey: string
}>

const upsertWidget = async (o: WidgetOverrides = {}) => {
  const publicId = o.publicId ?? testWidgetId()
  const { id: _id, publicId: _pub, ...rest } = o
  if (Object.keys(rest).length === 0) {
    const existing = await db().widget.findUnique({ where: { publicId } })
    if (existing) return existing
  }
  return db().widget.upsert({
    where: { publicId },
    update: rest,
    create: {
      id: o.id ?? uuidv7(),
      publicId,
      type: o.type ?? 'test-widget',
      nom: o.nom ?? 'Widget de test',
      joinKey: o.joinKey ?? 'testKey',
    },
  })
}

function widget(): Promise<WidgetModel>
function widget(override: WidgetOverrides): Promise<WidgetModel>
function widget(
  o1: WidgetOverrides,
  o2: WidgetOverrides,
  ...rest: WidgetOverrides[]
): Promise<WidgetModel[]>
async function widget(...overrides: WidgetOverrides[]): Promise<WidgetModel | WidgetModel[]> {
  if (overrides.length <= 1) return upsertWidget(overrides[0])
  const results: WidgetModel[] = []
  for (const o of overrides) results.push(await upsertWidget(o))
  return results
}

// --- ReferentielWidget (deps requises) ---------------------------------------

type ReferentielWidgetOverrides = {
  referentiel: ReferentielOverrides
  widget: WidgetOverrides
}

const upsertReferentielWidget = async (o: ReferentielWidgetOverrides) => {
  const referentielRow = await upsertReferentiel(o.referentiel)
  const widgetRow = await upsertWidget(o.widget)
  return db().referentielWidget.upsert({
    where: {
      referentielId_widgetId: {
        referentielId: referentielRow.id,
        widgetId: widgetRow.id,
      },
    },
    update: {},
    create: { referentielId: referentielRow.id, widgetId: widgetRow.id },
  })
}

function referentielWidget(override: ReferentielWidgetOverrides): Promise<ReferentielWidgetModel>
function referentielWidget(
  o1: ReferentielWidgetOverrides,
  o2: ReferentielWidgetOverrides,
  ...rest: ReferentielWidgetOverrides[]
): Promise<ReferentielWidgetModel[]>
async function referentielWidget(
  ...overrides: ReferentielWidgetOverrides[]
): Promise<ReferentielWidgetModel | ReferentielWidgetModel[]> {
  if (overrides.length === 1) return upsertReferentielWidget(overrides[0]!)
  const results: ReferentielWidgetModel[] = []
  for (const o of overrides) results.push(await upsertReferentielWidget(o))
  return results
}

// --- IndicateurReferentiel (deps requises) -----------------------------------

type IndicateurReferentielOverrides = {
  indicateur: IndicateurOverrides
  referentiel: ReferentielOverrides
  fonctionAgregation?: FonctionAgregation
}

const upsertIndicateurReferentiel = async (o: IndicateurReferentielOverrides) => {
  const indicateurRow = await upsertIndicateur(o.indicateur)
  const referentielRow = await upsertReferentiel(o.referentiel)
  const fonctionAgregation = o.fonctionAgregation ?? 'SUM'
  return db().indicateurReferentiel.upsert({
    where: {
      indicateurId_referentielId: {
        indicateurId: indicateurRow.id,
        referentielId: referentielRow.id,
      },
    },
    update: { fonctionAgregation },
    create: {
      indicateurId: indicateurRow.id,
      referentielId: referentielRow.id,
      fonctionAgregation,
    },
  })
}

function indicateurReferentiel(
  override: IndicateurReferentielOverrides,
): Promise<IndicateurReferentielModel>
function indicateurReferentiel(
  o1: IndicateurReferentielOverrides,
  o2: IndicateurReferentielOverrides,
  ...rest: IndicateurReferentielOverrides[]
): Promise<IndicateurReferentielModel[]>
async function indicateurReferentiel(
  ...overrides: IndicateurReferentielOverrides[]
): Promise<IndicateurReferentielModel | IndicateurReferentielModel[]> {
  if (overrides.length === 1) return upsertIndicateurReferentiel(overrides[0]!)
  const results: IndicateurReferentielModel[] = []
  for (const o of overrides) results.push(await upsertIndicateurReferentiel(o))
  return results
}

// --- Relation (deps requises) ------------------------------------------------

type RelationOverrides = {
  parent: IndividuOverrides
  child: IndividuOverrides
} & Partial<{ id: string }>

const upsertRelation = async (o: RelationOverrides) => {
  const parent = await upsertIndividu(o.parent)
  const child = await upsertIndividu(o.child)
  return db().relation.upsert({
    where: {
      parentId_childId: {
        parentId: parent.id,
        childId: child.id,
      },
    },
    update: {},
    create: { id: o.id ?? uuidv7(), parentId: parent.id, childId: child.id },
  })
}

function relation(override: RelationOverrides): Promise<RelationModel>
function relation(
  o1: RelationOverrides,
  o2: RelationOverrides,
  ...rest: RelationOverrides[]
): Promise<RelationModel[]>
async function relation(
  ...overrides: RelationOverrides[]
): Promise<RelationModel | RelationModel[]> {
  if (overrides.length === 1) return upsertRelation(overrides[0]!)
  const results: RelationModel[] = []
  for (const o of overrides) results.push(await upsertRelation(o))
  return results
}

// --- Axe ---------------------------------------------------------------------

type AxeOverrides = Partial<{
  id: string
  publicId: string
  nom: string
  description: string | null
}>

const upsertAxe = async (o: AxeOverrides = {}) => {
  const create = {
    id: uuidv7(),
    publicId: testAxeId(),
    nom: 'Axe de test',
    description: null,
    ...o,
  }
  const { id: _id, publicId: _pub, ...update } = o
  if (Object.keys(update).length === 0) {
    const existing = await db().axe.findUnique({ where: { publicId: create.publicId } })
    if (existing) return existing
  }
  return db().axe.upsert({
    where: { publicId: create.publicId },
    update,
    create,
  })
}

function axe(): Promise<AxeModel>
function axe(override: AxeOverrides): Promise<AxeModel>
function axe(o1: AxeOverrides, o2: AxeOverrides, ...rest: AxeOverrides[]): Promise<AxeModel[]>
async function axe(...overrides: AxeOverrides[]): Promise<AxeModel | AxeModel[]> {
  if (overrides.length <= 1) return upsertAxe(overrides[0])
  const results: AxeModel[] = []
  for (const o of overrides) results.push(await upsertAxe(o))
  return results
}

// --- NiveauAxe ---------------------------------------------------------------

// Identifié par (axe, ordre). Sans `axe`, un nouvel axe est créé.
type NiveauAxeOverrides = Partial<{
  id: string
  axe: AxeOverrides
  nom: string
  ordre: number
}>

const DEFAULT_NIVEAU_AXE_ORDRE = 1

const upsertNiveauAxe = async (o: NiveauAxeOverrides = {}) => {
  const axeRow = await upsertAxe(o.axe)
  const ordre = o.ordre ?? DEFAULT_NIVEAU_AXE_ORDRE
  const { id: _id, axe: _axe, ordre: _ordre, ...update } = o
  return db().niveauAxe.upsert({
    where: { axeId_ordre: { axeId: axeRow.id, ordre } },
    update,
    create: {
      id: o.id ?? uuidv7(),
      axeId: axeRow.id,
      nom: o.nom ?? 'Niveau de test',
      ordre,
    },
  })
}

function niveauAxe(): Promise<NiveauAxeModel>
function niveauAxe(override: NiveauAxeOverrides): Promise<NiveauAxeModel>
function niveauAxe(
  o1: NiveauAxeOverrides,
  o2: NiveauAxeOverrides,
  ...rest: NiveauAxeOverrides[]
): Promise<NiveauAxeModel[]>
async function niveauAxe(
  ...overrides: NiveauAxeOverrides[]
): Promise<NiveauAxeModel | NiveauAxeModel[]> {
  if (overrides.length <= 1) return upsertNiveauAxe(overrides[0])
  const results: NiveauAxeModel[] = []
  for (const o of overrides) results.push(await upsertNiveauAxe(o))
  return results
}

// --- Modalite ----------------------------------------------------------------

// L'axe de la modalité est celui de son niveau. Sans `niveau`, un nouvel axe à
// un niveau est créé. La fixture ne vérifie pas la règle applicative sur le
// parent (même axe, niveau précédent) : les tests des contrôles en ont besoin.
type ModaliteOverrides = Partial<{
  id: string
  publicId: string
  nom: string
  niveau: NiveauAxeOverrides
  parent: ModaliteOverrides | null
}>

// `undefined` laisse le parent tel quel, `null` le retire, un objet le crée au besoin.
const resolveParentId = async (
  parent: ModaliteOverrides | null | undefined,
): Promise<string | null | undefined> => {
  if (parent === undefined) return undefined
  if (parent === null) return null
  return (await upsertModalite(parent)).id
}

const upsertModalite = async (o: ModaliteOverrides = {}): Promise<ModaliteModel> => {
  const publicId = o.publicId ?? testModaliteId()
  const existing = await db().modalite.findUnique({ where: { publicId } })
  const { id: _id, publicId: _pub, niveau: _niveau, parent: _parent, ...rest } = o

  const niveauRow = o.niveau || !existing ? await upsertNiveauAxe(o.niveau) : null
  const parentId = await resolveParentId(o.parent)

  if (existing) {
    const update = {
      ...rest,
      ...(niveauRow ? { axeId: niveauRow.axeId, niveauAxeId: niveauRow.id } : {}),
      ...(parentId === undefined ? {} : { parentId }),
    }
    if (Object.keys(update).length === 0) return existing
    return db().modalite.update({ where: { id: existing.id }, data: update })
  }

  return db().modalite.create({
    data: {
      id: o.id ?? uuidv7(),
      publicId,
      nom: o.nom ?? 'Modalité de test',
      axeId: niveauRow!.axeId,
      niveauAxeId: niveauRow!.id,
      parentId: parentId ?? null,
    },
  })
}

function modalite(): Promise<ModaliteModel>
function modalite(override: ModaliteOverrides): Promise<ModaliteModel>
function modalite(
  o1: ModaliteOverrides,
  o2: ModaliteOverrides,
  ...rest: ModaliteOverrides[]
): Promise<ModaliteModel[]>
async function modalite(
  ...overrides: ModaliteOverrides[]
): Promise<ModaliteModel | ModaliteModel[]> {
  if (overrides.length <= 1) return upsertModalite(overrides[0])
  const results: ModaliteModel[] = []
  for (const o of overrides) results.push(await upsertModalite(o))
  return results
}

// --- Combinaison --------------------------------------------------------------

// Combinaison des modalités données (créées au besoin), retrouvée par sa clé.
// Sans modalité : la combinaison vide, créée par la migration.
type CombinaisonOverrides = { modalites?: ModaliteOverrides[] }

const upsertCombinaison = async (o: CombinaisonOverrides = {}): Promise<CombinaisonModel> => {
  const modaliteRows: ModaliteModel[] = []
  for (const modalite of o.modalites ?? []) modaliteRows.push(await upsertModalite(modalite))
  const cle = combinaisonKey({ modalites: modaliteRows })
  const existing = await db().combinaison.findUnique({ where: { cle } })
  if (existing) return existing
  return db().combinaison.create({
    data: {
      id: uuidv7(),
      cle,
      modalites: {
        create: modaliteRows.map((modalite) => ({
          axeId: modalite.axeId,
          modaliteId: modalite.id,
        })),
      },
    },
  })
}

function combinaison(): Promise<CombinaisonModel>
function combinaison(override: CombinaisonOverrides): Promise<CombinaisonModel>
function combinaison(
  o1: CombinaisonOverrides,
  o2: CombinaisonOverrides,
  ...rest: CombinaisonOverrides[]
): Promise<CombinaisonModel[]>
async function combinaison(
  ...overrides: CombinaisonOverrides[]
): Promise<CombinaisonModel | CombinaisonModel[]> {
  if (overrides.length <= 1) return upsertCombinaison(overrides[0])
  const results: CombinaisonModel[] = []
  for (const o of overrides) results.push(await upsertCombinaison(o))
  return results
}

// --- IndicateurAxe (deps requises) -------------------------------------------

type IndicateurAxeOverrides = {
  indicateur: IndicateurOverrides
  axe: AxeOverrides
} & Partial<{ ordre: number; fonction: FonctionAgregationAxe }>

const DEFAULT_INDICATEUR_AXE_ORDRE = 1

const upsertIndicateurAxe = async (o: IndicateurAxeOverrides) => {
  const indicateurRow = await upsertIndicateur(o.indicateur)
  const axeRow = await upsertAxe(o.axe)
  const ordre = o.ordre ?? DEFAULT_INDICATEUR_AXE_ORDRE
  const fonction = o.fonction ?? 'SUM'
  return db().indicateurAxe.upsert({
    where: { indicateurId_axeId: { indicateurId: indicateurRow.id, axeId: axeRow.id } },
    update: { ordre, fonction },
    create: { indicateurId: indicateurRow.id, axeId: axeRow.id, ordre, fonction },
  })
}

function indicateurAxe(override: IndicateurAxeOverrides): Promise<IndicateurAxeModel>
function indicateurAxe(
  o1: IndicateurAxeOverrides,
  o2: IndicateurAxeOverrides,
  ...rest: IndicateurAxeOverrides[]
): Promise<IndicateurAxeModel[]>
async function indicateurAxe(
  ...overrides: IndicateurAxeOverrides[]
): Promise<IndicateurAxeModel | IndicateurAxeModel[]> {
  if (overrides.length === 1) return upsertIndicateurAxe(overrides[0]!)
  const results: IndicateurAxeModel[] = []
  for (const o of overrides) results.push(await upsertIndicateurAxe(o))
  return results
}

// --- ValeurAvancement (deps requises) ----------------------------------------

// Sans `combinaison` : la combinaison vide (indicateur sans axe).
type ValeurAvancementOverrides = {
  indicateur: IndicateurOverrides
  individu: IndividuOverrides
} & Partial<{ id: string; date: string; valeur: number; combinaison: CombinaisonOverrides }>

const DEFAULT_VALEUR_AVANCEMENT_DATE = '2024-01-01'
const DEFAULT_VALEUR_AVANCEMENT_VALEUR = 10

const upsertValeurAvancement = async (o: ValeurAvancementOverrides) => {
  const indicateurRow = await upsertIndicateur(o.indicateur)
  const individuRow = await upsertIndividu(o.individu)
  const combinaisonId = o.combinaison
    ? (await upsertCombinaison(o.combinaison)).id
    : await getEmptyCombinaisonId()
  const date = o.date ?? DEFAULT_VALEUR_AVANCEMENT_DATE
  const valeur = o.valeur ?? DEFAULT_VALEUR_AVANCEMENT_VALEUR
  return db().valeurAvancement.upsert({
    where: {
      valeur_avancement_cellule_unique: {
        indicateurId: indicateurRow.id,
        individuId: individuRow.id,
        combinaisonId,
        date,
      },
    },
    update: { valeur },
    create: {
      id: o.id ?? uuidv7(),
      indicateurId: indicateurRow.id,
      individuId: individuRow.id,
      combinaisonId,
      date,
      valeur,
    },
  })
}

function valeurAvancement(override: ValeurAvancementOverrides): Promise<ValeurAvancementModel>
function valeurAvancement(
  o1: ValeurAvancementOverrides,
  o2: ValeurAvancementOverrides,
  ...rest: ValeurAvancementOverrides[]
): Promise<ValeurAvancementModel[]>
async function valeurAvancement(
  ...overrides: ValeurAvancementOverrides[]
): Promise<ValeurAvancementModel | ValeurAvancementModel[]> {
  if (overrides.length === 1) return upsertValeurAvancement(overrides[0]!)
  const results: ValeurAvancementModel[] = []
  for (const o of overrides) results.push(await upsertValeurAvancement(o))
  return results
}

// --- ObjectifIndicateurIndividu (deps requises) -------------------------------

type ObjectifIndicateurIndividuOverrides = {
  indicateur: IndicateurOverrides
  individu: IndividuOverrides
} & Partial<{ id: string; dateCible: string; valeurCible: number }>

const DEFAULT_OBJECTIF_INDICATEUR_INDIVIDU_DATE_CIBLE = '2024-01-01'
const DEFAULT_OBJECTIF_INDICATEUR_INDIVIDU_VALEUR_CIBLE = 100

const upsertObjectifIndicateurIndividu = async (o: ObjectifIndicateurIndividuOverrides) => {
  const indicateurRow = await upsertIndicateur(o.indicateur)
  const individuRow = await upsertIndividu(o.individu)
  const dateCible = o.dateCible ?? DEFAULT_OBJECTIF_INDICATEUR_INDIVIDU_DATE_CIBLE
  const valeurCible = o.valeurCible ?? DEFAULT_OBJECTIF_INDICATEUR_INDIVIDU_VALEUR_CIBLE
  return db().objectifIndicateurIndividu.upsert({
    where: {
      objectif_indicateur_individu_unique: {
        indicateurId: indicateurRow.id,
        individuId: individuRow.id,
        dateCible,
      },
    },
    update: { valeurCible },
    create: {
      id: o.id ?? uuidv7(),
      indicateurId: indicateurRow.id,
      individuId: individuRow.id,
      dateCible,
      valeurCible,
    },
  })
}

function objectifIndicateurIndividu(
  override: ObjectifIndicateurIndividuOverrides,
): Promise<ObjectifIndicateurIndividuModel>
function objectifIndicateurIndividu(
  o1: ObjectifIndicateurIndividuOverrides,
  o2: ObjectifIndicateurIndividuOverrides,
  ...rest: ObjectifIndicateurIndividuOverrides[]
): Promise<ObjectifIndicateurIndividuModel[]>
async function objectifIndicateurIndividu(
  ...overrides: ObjectifIndicateurIndividuOverrides[]
): Promise<ObjectifIndicateurIndividuModel | ObjectifIndicateurIndividuModel[]> {
  if (overrides.length === 1) return upsertObjectifIndicateurIndividu(overrides[0]!)
  const results: ObjectifIndicateurIndividuModel[] = []
  for (const o of overrides) results.push(await upsertObjectifIndicateurIndividu(o))
  return results
}

// --- Collection ------------------------------------------------------------------

type CollectionOverrides = Partial<{
  id: string
  publicId: string
  nom: string
  description: string | null
  visibilite: Visibilite
  indicateurs: IndicateurOverrides[]
}>

const upsertCollection = async (o: CollectionOverrides = {}) => {
  const publicId = o.publicId ?? testCollectionId()
  const { indicateurs, id: _id, publicId: _pub, ...rest } = o
  const create = {
    id: o.id ?? uuidv7(),
    publicId,
    nom: o.nom ?? 'Collection de test',
    description: o.description ?? null,
    visibilite: o.visibilite ?? Visibilite.PRIVE,
  }
  const collection = await db().collection.upsert({
    where: { publicId },
    update: rest,
    create,
  })
  if (indicateurs) {
    for (const indicateurOverride of indicateurs) {
      const indicateurRow = await upsertIndicateur(indicateurOverride)
      await db().collectionIndicateur.upsert({
        where: {
          collectionId_indicateurId: {
            collectionId: collection.id,
            indicateurId: indicateurRow.id,
          },
        },
        update: {},
        create: { collectionId: collection.id, indicateurId: indicateurRow.id },
      })
    }
  }
  return collection
}

function collection(): Promise<CollectionModel>
function collection(override: CollectionOverrides): Promise<CollectionModel>
function collection(
  o1: CollectionOverrides,
  o2: CollectionOverrides,
  ...rest: CollectionOverrides[]
): Promise<CollectionModel[]>
async function collection(
  ...overrides: CollectionOverrides[]
): Promise<CollectionModel | CollectionModel[]> {
  if (overrides.length <= 1) return upsertCollection(overrides[0])
  const results: CollectionModel[] = []
  for (const o of overrides) results.push(await upsertCollection(o))
  return results
}

// --- ApiKey ------------------------------------------------------------------

type PrincipalIndicateurPermissionOverrides = {
  indicateur: IndicateurOverrides
  action: IndicateurPermissionAction
}

type PrincipalCollectionPermissionOverrides = {
  collection: CollectionOverrides
  action: CollectionPermissionAction
}

type ApiKeyOverrides = Partial<{
  id: string
  label: string
  rawKey: string
  prefix: string
  role: ApiKeyRole
  expiresAt: Date | null
  revokedAt: Date | null
  lastUsedAt: Date | null
  permissions: PrincipalIndicateurPermissionOverrides[]
  collectionPermissions: PrincipalCollectionPermissionOverrides[]
}>

const grantPermissions = async (
  principalId: string,
  permissions: PrincipalIndicateurPermissionOverrides[] | undefined,
): Promise<void> => {
  if (!permissions || permissions.length === 0) return
  for (const p of permissions) {
    await upsertIndicateurPermission({ principalId, ...p })
  }
}

const grantCollectionPermissions = async (
  principalId: string,
  permissions: PrincipalCollectionPermissionOverrides[] | undefined,
): Promise<void> => {
  if (!permissions || permissions.length === 0) return
  for (const p of permissions) {
    await upsertCollectionPermission({ principalId, ...p })
  }
}

const upsertApiKey = async (o: ApiKeyOverrides = {}) => {
  const rawKey = o.rawKey ?? testApiKeyRawKey()
  const keyHash = hashApiKey(rawKey, env.API_KEY_HMAC_SECRET)
  const create = {
    id: o.id ?? uuidv7(),
    label: o.label ?? 'API key de test',
    keyHash,
    prefix: o.prefix ?? rawKey.slice(0, 20),
    role: o.role ?? ApiKeyRole.CONTRIBUTOR,
    expiresAt: o.expiresAt ?? null,
    revokedAt: o.revokedAt ?? null,
    lastUsedAt: o.lastUsedAt ?? null,
  }
  const { id: _id, rawKey: _raw, permissions, collectionPermissions, ...update } = o
  const existing = await db().apiKey.findUnique({ where: { keyHash } })
  if (existing) {
    await grantPermissions(existing.id, permissions)
    await grantCollectionPermissions(existing.id, collectionPermissions)
    if (Object.keys(update).length === 0) return existing
    return db().apiKey.update({ where: { keyHash }, data: update })
  }
  await db().principal.create({ data: { id: create.id } })
  const created = await db().apiKey.create({ data: create })
  await grantPermissions(created.id, permissions)
  await grantCollectionPermissions(created.id, collectionPermissions)
  return created
}

function apiKey(): Promise<ApiKeyModel>
function apiKey(override: ApiKeyOverrides): Promise<ApiKeyModel>
function apiKey(
  o1: ApiKeyOverrides,
  o2: ApiKeyOverrides,
  ...rest: ApiKeyOverrides[]
): Promise<ApiKeyModel[]>
async function apiKey(...overrides: ApiKeyOverrides[]): Promise<ApiKeyModel | ApiKeyModel[]> {
  if (overrides.length <= 1) return upsertApiKey(overrides[0])
  const results: ApiKeyModel[] = []
  for (const o of overrides) results.push(await upsertApiKey(o))
  return results
}

// --- Utilisateur -------------------------------------------------------------

type UtilisateurOverrides = Partial<{
  id: string
  email: string
  nom: string
  prenom: string
  service: string
  fonction: string
  identite: { provider: ProviderType; providerSub: string }
  permissions: PrincipalIndicateurPermissionOverrides[]
  collectionPermissions: PrincipalCollectionPermissionOverrides[]
}>

const upsertUtilisateur = async (o: UtilisateurOverrides = {}) => {
  const email = o.email ?? testEmail()
  const existing = await db().utilisateur.findUnique({ where: { email } })
  if (existing) {
    await grantPermissions(existing.id, o.permissions)
    await grantCollectionPermissions(existing.id, o.collectionPermissions)
    return existing
  }
  const id = o.id ?? uuidv7()
  await db().principal.create({ data: { id } })
  const created = await db().utilisateur.create({
    data: {
      id,
      email,
      nom: o.nom ?? 'Doe',
      prenom: o.prenom ?? 'John',
      service: o.service ?? 'DITP',
      fonction: o.fonction ?? 'Agent',
    },
  })
  if (o.identite) {
    await db().identiteExterne.create({
      data: {
        provider: o.identite.provider,
        providerSub: o.identite.providerSub,
        utilisateurId: id,
      },
    })
  }
  await grantPermissions(created.id, o.permissions)
  await grantCollectionPermissions(created.id, o.collectionPermissions)
  return created
}

function utilisateur(): Promise<UtilisateurModel>
function utilisateur(override: UtilisateurOverrides): Promise<UtilisateurModel>
function utilisateur(
  o1: UtilisateurOverrides,
  o2: UtilisateurOverrides,
  ...rest: UtilisateurOverrides[]
): Promise<UtilisateurModel[]>
async function utilisateur(
  ...overrides: UtilisateurOverrides[]
): Promise<UtilisateurModel | UtilisateurModel[]> {
  if (overrides.length <= 1) return upsertUtilisateur(overrides[0])
  const results: UtilisateurModel[] = []
  for (const o of overrides) results.push(await upsertUtilisateur(o))
  return results
}

// --- Assistant ---------------------------------------------------------------

/** Un utilisateur qui peut se servir de l'assistant : assistant actif, utilisateur autorisé. */
const assistantUtilisateur = async (o: UtilisateurOverrides = {}): Promise<UtilisateurModel> => {
  const row = await upsertUtilisateur(o)
  await db().assistantParametres.upsert({
    where: { id: 1 },
    update: { actif: true },
    create: { id: 1, actif: true },
  })
  await db().assistantAccesUtilisateur.upsert({
    where: { utilisateurId: row.id },
    update: {},
    create: { utilisateurId: row.id },
  })
  return row
}

// --- IndicateurPermission (deps requises) ------------------------------------

type IndicateurPermissionOverrides = {
  principalId: string
  indicateur: IndicateurOverrides
  action: IndicateurPermissionAction
}

const upsertIndicateurPermission = async (o: IndicateurPermissionOverrides) => {
  const indicateurRow = await upsertIndicateur(o.indicateur)
  return db().indicateurPermission.upsert({
    where: {
      principalId_indicateurId_action: {
        principalId: o.principalId,
        indicateurId: indicateurRow.id,
        action: o.action,
      },
    },
    update: {},
    create: {
      principalId: o.principalId,
      indicateurId: indicateurRow.id,
      action: o.action,
    },
  })
}

function indicateurPermission(
  override: IndicateurPermissionOverrides,
): Promise<IndicateurPermissionModel>
function indicateurPermission(
  o1: IndicateurPermissionOverrides,
  o2: IndicateurPermissionOverrides,
  ...rest: IndicateurPermissionOverrides[]
): Promise<IndicateurPermissionModel[]>
async function indicateurPermission(
  ...overrides: IndicateurPermissionOverrides[]
): Promise<IndicateurPermissionModel | IndicateurPermissionModel[]> {
  if (overrides.length === 1) return upsertIndicateurPermission(overrides[0]!)
  const results: IndicateurPermissionModel[] = []
  for (const o of overrides) results.push(await upsertIndicateurPermission(o))
  return results
}

// --- CollectionPermission (deps requises) ----------------------------------------

type CollectionPermissionOverrides = {
  principalId: string
  collection: CollectionOverrides
  action: CollectionPermissionAction
}

const upsertCollectionPermission = async (o: CollectionPermissionOverrides) => {
  const collectionRow = await upsertCollection(o.collection)
  return db().collectionPermission.upsert({
    where: {
      principalId_collectionId_action: {
        principalId: o.principalId,
        collectionId: collectionRow.id,
        action: o.action,
      },
    },
    update: {},
    create: {
      principalId: o.principalId,
      collectionId: collectionRow.id,
      action: o.action,
    },
  })
}

function collectionPermission(
  override: CollectionPermissionOverrides,
): Promise<CollectionPermissionModel>
function collectionPermission(
  o1: CollectionPermissionOverrides,
  o2: CollectionPermissionOverrides,
  ...rest: CollectionPermissionOverrides[]
): Promise<CollectionPermissionModel[]>
async function collectionPermission(
  ...overrides: CollectionPermissionOverrides[]
): Promise<CollectionPermissionModel | CollectionPermissionModel[]> {
  if (overrides.length === 1) return upsertCollectionPermission(overrides[0]!)
  const results: CollectionPermissionModel[] = []
  for (const o of overrides) results.push(await upsertCollectionPermission(o))
  return results
}

// --- CollectionResponsable (deps requises) ----------------------------------------

type CollectionResponsableOverrides = {
  collection: CollectionOverrides
  utilisateur: UtilisateurOverrides
}

const upsertCollectionResponsable = async (o: CollectionResponsableOverrides) => {
  const collectionRow = await upsertCollection(o.collection)
  const utilisateurRow = await upsertUtilisateur(o.utilisateur)
  return db().collectionResponsable.upsert({
    where: {
      collectionId_utilisateurId: {
        collectionId: collectionRow.id,
        utilisateurId: utilisateurRow.id,
      },
    },
    update: {},
    create: { collectionId: collectionRow.id, utilisateurId: utilisateurRow.id },
  })
}

function collectionResponsable(
  override: CollectionResponsableOverrides,
): Promise<CollectionResponsableModel>
function collectionResponsable(
  o1: CollectionResponsableOverrides,
  o2: CollectionResponsableOverrides,
  ...rest: CollectionResponsableOverrides[]
): Promise<CollectionResponsableModel[]>
async function collectionResponsable(
  ...overrides: CollectionResponsableOverrides[]
): Promise<CollectionResponsableModel | CollectionResponsableModel[]> {
  if (overrides.length === 1) return upsertCollectionResponsable(overrides[0]!)
  const results: CollectionResponsableModel[] = []
  for (const o of overrides) results.push(await upsertCollectionResponsable(o))
  return results
}

// --- IndicateurResponsable (deps requises) -----------------------------------

type IndicateurResponsableOverrides = {
  indicateur: IndicateurOverrides
  utilisateur: UtilisateurOverrides
}

const upsertIndicateurResponsable = async (o: IndicateurResponsableOverrides) => {
  const indicateurRow = await upsertIndicateur(o.indicateur)
  const utilisateurRow = await upsertUtilisateur(o.utilisateur)
  return db().indicateurResponsable.upsert({
    where: {
      indicateurId_utilisateurId: {
        indicateurId: indicateurRow.id,
        utilisateurId: utilisateurRow.id,
      },
    },
    update: {},
    create: { indicateurId: indicateurRow.id, utilisateurId: utilisateurRow.id },
  })
}

function indicateurResponsable(
  override: IndicateurResponsableOverrides,
): Promise<IndicateurResponsableModel>
function indicateurResponsable(
  o1: IndicateurResponsableOverrides,
  o2: IndicateurResponsableOverrides,
  ...rest: IndicateurResponsableOverrides[]
): Promise<IndicateurResponsableModel[]>
async function indicateurResponsable(
  ...overrides: IndicateurResponsableOverrides[]
): Promise<IndicateurResponsableModel | IndicateurResponsableModel[]> {
  if (overrides.length === 1) return upsertIndicateurResponsable(overrides[0]!)
  const results: IndicateurResponsableModel[] = []
  for (const o of overrides) results.push(await upsertIndicateurResponsable(o))
  return results
}

// --- IndicateurEpingle (deps requises) ---------------------------------------

type IndicateurEpingleOverrides = {
  indicateur: IndicateurOverrides
  utilisateur: UtilisateurOverrides
}

const upsertIndicateurEpingle = async (o: IndicateurEpingleOverrides) => {
  const indicateurRow = await upsertIndicateur(o.indicateur)
  const utilisateurRow = await upsertUtilisateur(o.utilisateur)
  return db().indicateurEpingle.upsert({
    where: {
      utilisateurId_indicateurId: {
        utilisateurId: utilisateurRow.id,
        indicateurId: indicateurRow.id,
      },
    },
    update: {},
    create: { utilisateurId: utilisateurRow.id, indicateurId: indicateurRow.id },
  })
}

function indicateurEpingle(override: IndicateurEpingleOverrides): Promise<IndicateurEpingleModel>
function indicateurEpingle(
  o1: IndicateurEpingleOverrides,
  o2: IndicateurEpingleOverrides,
  ...rest: IndicateurEpingleOverrides[]
): Promise<IndicateurEpingleModel[]>
async function indicateurEpingle(
  ...overrides: IndicateurEpingleOverrides[]
): Promise<IndicateurEpingleModel | IndicateurEpingleModel[]> {
  if (overrides.length === 1) return upsertIndicateurEpingle(overrides[0]!)
  const results: IndicateurEpingleModel[] = []
  for (const o of overrides) results.push(await upsertIndicateurEpingle(o))
  return results
}

// --- Commentaire (indicateur + individu) -------------------------------------

type CommentaireOverrides = {
  indicateur: IndicateurOverrides
  individu: IndividuOverrides
  createdBy: string
} & Partial<{
  id: string
  contenu: string
  contenuTexte: string
  statut: 'BROUILLON' | 'PUBLIE'
  type: 'DEFAUT' | 'CONFIANCE'
}>

const upsertCommentaire = async (o: CommentaireOverrides) => {
  const indicateurRow = await upsertIndicateur(o.indicateur)
  const individuRow = await upsertIndividu(o.individu)
  return db().commentaire.create({
    data: {
      id: o.id ?? uuidv7(),
      contenu: o.contenu ?? '<p>Commentaire de test</p>',
      contenuTexte: o.contenuTexte ?? 'Commentaire de test',
      statut: o.statut ?? 'PUBLIE',
      createdBy: o.createdBy,
      updatedBy: o.createdBy,
      indicateurIndividu: {
        create: {
          indicateurId: indicateurRow.id,
          individuId: individuRow.id,
          type: o.type ?? 'DEFAUT',
        },
      },
    },
    include: { indicateurIndividu: true },
  })
}

async function commentaire(override: CommentaireOverrides) {
  return upsertCommentaire(override)
}

// --- Niveau de confiance (commentaire CONFIANCE publié + son indice) ----------

type NiveauConfianceOverrides = Omit<CommentaireOverrides, 'type'> & {
  indice: IndiceConfiance
}

async function niveauConfiance({ indice, ...override }: NiveauConfianceOverrides) {
  const commentaireRow = await upsertCommentaire({ ...override, type: 'CONFIANCE' })
  return db().niveauConfiance.create({
    data: {
      id: uuidv7(),
      commentaireId: commentaireRow.id,
      indice,
      createdBy: override.createdBy,
      updatedBy: override.createdBy,
    },
  })
}

// --- Organisme ---------------------------------------------------------------

type OrganismeOverrides = Partial<{
  id: string
  nom: string
}>

const upsertOrganisme = async (o: OrganismeOverrides = {}): Promise<OrganismeModel> => {
  const id = o.id ?? uuidv7()
  return db().organisme.upsert({
    where: { id },
    update: { nom: o.nom ?? 'Organisme Test' },
    create: {
      id,
      nom: o.nom ?? 'Organisme Test',
    },
  })
}

function organisme(): Promise<OrganismeModel>
function organisme(override: OrganismeOverrides): Promise<OrganismeModel>
async function organisme(override?: OrganismeOverrides): Promise<OrganismeModel> {
  return upsertOrganisme(override)
}

// --- ContactUtile ------------------------------------------------------------

type ContactUtileOverrides = Partial<{
  id: string
  nom: string
  description: string | null
  telephone: string | null
  email: string | null
  url: string | null
  adresse: string | null
  organisme: OrganismeOverrides
}>

const upsertContactUtile = async (o: ContactUtileOverrides = {}): Promise<ContactUtileModel> => {
  const organismeRow = await upsertOrganisme(o.organisme)
  const id = o.id ?? uuidv7()
  return db().contactUtile.upsert({
    where: { id },
    update: {},
    create: {
      id,
      organismeId: organismeRow.id,
      nom: o.nom ?? 'Contact Test',
      description: o.description ?? null,
      telephone: o.telephone ?? null,
      email: o.email ?? null,
      url: o.url ?? null,
      adresse: o.adresse ?? null,
    },
  })
}

function contactUtile(): Promise<ContactUtileModel>
function contactUtile(override: ContactUtileOverrides): Promise<ContactUtileModel>
async function contactUtile(override?: ContactUtileOverrides): Promise<ContactUtileModel> {
  return upsertContactUtile(override)
}

// --- CollectionContactUtile ------------------------------------------------------

type CollectionContactUtileOverrides = {
  collection?: CollectionOverrides
  contactUtile?: ContactUtileOverrides
}

const upsertCollectionContactUtile = async (
  o: CollectionContactUtileOverrides,
): Promise<CollectionContactUtileModel> => {
  const collectionRow = await upsertCollection(o.collection)
  const contactUtileRow = await upsertContactUtile(o.contactUtile)
  return db().collectionContactUtile.upsert({
    where: {
      collectionId_contactUtileId: {
        collectionId: collectionRow.id,
        contactUtileId: contactUtileRow.id,
      },
    },
    update: {},
    create: { collectionId: collectionRow.id, contactUtileId: contactUtileRow.id },
  })
}

function collectionContactUtile(
  override: CollectionContactUtileOverrides,
): Promise<CollectionContactUtileModel>
async function collectionContactUtile(
  override: CollectionContactUtileOverrides,
): Promise<CollectionContactUtileModel> {
  return upsertCollectionContactUtile(override)
}

// --- Feature ---------------------------------------------------------

type FeatureOverrides = Partial<{
  id: string
  key: string
  nom: string
  etat: FeatureEtat
  utilisateurs: { id: string }[]
}>

// Upsert sur `key` : une feature référencée par le code (TABLEAU_VALEURS) existe déjà, insérée
// par sa migration.
const upsertFeature = async ({ utilisateurs, ...o }: FeatureOverrides = {}) => {
  const create = {
    id: uuidv7(),
    key: testFeatureKey(),
    nom: 'Feature de test',
    etat: 'DESACTIVE' as const,
    ...o,
  }
  const { id: _id, key: _key, ...update } = o
  const upserted = await db().feature.upsert({
    where: { key: create.key },
    update,
    create,
  })
  for (const utilisateur of utilisateurs ?? []) {
    await db().featureUtilisateur.create({
      data: { featureId: upserted.id, utilisateurId: utilisateur.id },
    })
  }
  return upserted
}

function feature(): Promise<FeatureModel>
function feature(override: FeatureOverrides): Promise<FeatureModel>
async function feature(o?: FeatureOverrides): Promise<FeatureModel> {
  return upsertFeature(o)
}

export const fixtures = {
  indicateur,
  feature,
  commentaire,
  niveauConfiance,
  referentiel,
  individu,
  widget,
  referentielWidget,
  indicateurReferentiel,
  relation,
  axe,
  niveauAxe,
  modalite,
  indicateurAxe,
  combinaison,
  valeurAvancement,
  objectifIndicateurIndividu,
  collection,
  apiKey,
  utilisateur,
  assistantUtilisateur,
  indicateurPermission,
  collectionPermission,
  collectionResponsable,
  indicateurResponsable,
  indicateurEpingle,
  organisme,
  contactUtile,
  collectionContactUtile,
}
