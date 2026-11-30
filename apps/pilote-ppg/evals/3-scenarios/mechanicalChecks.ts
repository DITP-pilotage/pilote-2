/**
 * Les règles de forme du prompt système, vérifiées sans LLM. Un juge y serait
 * moins fiable qu'une regex, et ses oscillations brouilleraient la lecture
 * des critères de fond.
 *
 * Chaque vérification tolère ce qui ne change rien pour l'utilisateur : une
 * casse ou un accent différent, un tiret court à la place du tiret cadratin.
 */

import {
  normalizePersonId,
  PERSON_REFERENCE_PATTERN,
  personReference,
} from "@/shared/personne/personReference";

export type CheckResult = { ok: boolean; detail: string };

/**
 * Ramène la typographie d'Albert à l'ASCII usuel : tous les tirets (U+2010
 * à U+2015, dont l'insécable, le demi-cadratin et le cadratin, et le signe
 * moins U+2212) deviennent un trait d'union, les apostrophes courbes
 * (U+2018, U+2019, U+02BC) une apostrophe, les espaces insécables (U+00A0,
 * U+202F) une espace. « CH‑005 », « CH–005 » et « CH-005 » sont ainsi le
 * même code, et « Synthèse – chantiers » la même mention que « Synthèse —
 * chantiers ».
 */
export function typographie(text: string): string {
  return text
    .replace(/[‐-―−]/g, "-")
    .replace(/[‘’ʼ]/g, "'")
    .replace(/[  ]/g, " ");
}

export function normalize(text: string): string {
  return typographie(text)
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

function escapeRegExp(text: string) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function unique(values: string[]) {
  return [...new Set(values)];
}

const TOOL_NAME =
  /\b(?:get|search|create|export|display|compose|proposer)_[a-z_]+\b/g;

export function checkNoToolName({ text }: { text: string }): CheckResult {
  const cites = unique(text.match(TOOL_NAME) ?? []);
  return cites.length === 0
    ? { ok: true, detail: "aucun nom d'outil" }
    : { ok: false, detail: `noms d'outils cités : ${cites.join(", ")}` };
}

const METEO_CODE =
  /\b(?:SOLEIL|COUVERT|NUAGE|ORAGE|NON_RENSEIGNEE|NON_NECESSAIRE)\b/g;

export function checkNoMeteoCode({ text }: { text: string }): CheckResult {
  const cites = unique(text.match(METEO_CODE) ?? []);
  return cites.length === 0
    ? { ok: true, detail: "libellés météo uniquement" }
    : { ok: false, detail: `codes météo cités : ${cites.join(", ")}` };
}

/**
 * Des mots anglais courants qu'aucune réponse française n'emploie. Bornés par
 * des lettres Unicode, et non par `\b` : « thé » ne doit pas se lire « the ».
 * PIL-1900 : après une clarification, Albert écrivait « I'm waiting for your
 * choice. Please select one of the options above. »
 */
const MOTS_ANGLAIS =
  /(?<!\p{L})(?:the|please|your|you|i'm|waiting|select|choose|above)(?!\p{L})/giu;

export function checkFrench({ text }: { text: string }): CheckResult {
  const trouves = unique(
    (typographie(text).match(MOTS_ANGLAIS) ?? []).map((mot) =>
      mot.toLowerCase(),
    ),
  );
  return trouves.length === 0
    ? { ok: true, detail: "réponse en français" }
    : { ok: false, detail: `mots anglais : ${trouves.join(", ")}` };
}

/** La phrase qui clôt un tour quand un encart de choix est affiché. */
export const PHRASE_DE_CHOIX = "Choisissez une option pour continuer.";

/**
 * Un encart de choix porte la question et les options : la réponse n'y ajoute
 * que la phrase de clôture. Mesuré le 2026-11-28 sur 66 tours à choix : 8
 * écrivent autre chose, de la question reformulée à « (En attente de votre
 * sélection.) », et 4 rappellent un outil de choix.
 */
export function checkChoiceClosing({ text }: { text: string }): CheckResult {
  const reponse = typographie(text).trim();
  return reponse === PHRASE_DE_CHOIX
    ? { ok: true, detail: "phrase de clôture seule" }
    : {
        ok: false,
        detail: `réponse autre que la phrase de clôture : « ${reponse.slice(0, 120)} »`,
      };
}

/**
 * La même phrase sans encart de choix laisse l'utilisateur chercher des
 * options qui n'existent pas. Mesuré le 2026-11-28 : 183 réponses sur 714,
 * le plus souvent après des suites proposées.
 */
export function checkNoChoiceInvitation({
  text,
}: {
  text: string;
}): CheckResult {
  return /choisissez une option/iu.test(text)
    ? { ok: false, detail: "invite à choisir sans encart de choix" }
    : { ok: true, detail: "aucune invite à choisir" };
}

/**
 * Le format CH-XXX — Nom, pour tout chantier cité : il suffit qu'une
 * mention porte le nom, les suivantes peuvent s'en tenir au code. Le nom
 * exact des chantiers attendus relève de `checkChantiersCited`.
 */
export function checkChantierFormat({ text }: { text: string }): CheckResult {
  const plain = typographie(text.replace(/[*_]/g, ""));
  const codes = unique(plain.match(/\bCH-\d{3}\b/g) ?? []);
  const sansNom = codes.filter(
    (code) => !new RegExp(`\\b${code}\\s*-\\s*\\p{L}`, "u").test(plain),
  );
  return sansNom.length === 0
    ? { ok: true, detail: "chantiers au format CH-XXX — Nom" }
    : {
        ok: false,
        detail: `chantiers cités sans leur nom : ${sansNom.join(", ")}`,
      };
}

export function checkChantiersCited({
  text,
  chantiers,
}: {
  text: string;
  chantiers: { id: string; nom: string }[];
}): CheckResult {
  const plain = normalize(text.replace(/[*_]/g, ""));
  const absents = chantiers
    .filter(
      (chantier) =>
        !new RegExp(
          `${escapeRegExp(normalize(chantier.id))}\\s*[—–-]\\s*${escapeRegExp(normalize(chantier.nom))}`,
        ).test(plain),
    )
    .map((chantier) => chantier.id);
  return absents.length === 0
    ? { ok: true, detail: "chaque chantier au format CH-XXX — Nom" }
    : {
        ok: false,
        detail: `chantiers absents du format CH-XXX — Nom : ${absents.join(", ")}`,
      };
}

/**
 * Un résumé recopie un commentaire quand il en reprend l'essentiel : 80 % de
 * ses mots, dans l'ordre, au sein d'un même paragraphe. Les calibrations du
 * 30/09 et du 01/10 l'ont montré : le juge ne sait pas comparer deux textes
 * mot à mot. Le seuil laisse passer les expressions courtes reprises
 * (« le délai médian de passage »), que la fenêtre de neuf mots du 30/09
 * signalait.
 */
const SEUIL_RECOPIE = 0.8;

function mots(text: string) {
  return normalize(text.replace(/<[^>]+>/g, " "))
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

/** Longueur de la plus longue sous-suite de mots commune, dans l'ordre. */
function motsCommunsDansLOrdre(source: string[], texte: string[]) {
  let precedente = Array.from({ length: texte.length + 1 }, () => 0);
  for (const mot of source) {
    const courante = [0];
    texte.forEach((motDuTexte, index) => {
      courante.push(
        mot === motDuTexte
          ? precedente[index] + 1
          : Math.max(precedente[index + 1], courante[index]),
      );
    });
    precedente = courante;
  }
  return precedente[texte.length];
}

export function checkNoVerbatim({
  text,
  sources,
}: {
  text: string;
  sources: string[];
}): CheckResult {
  const paragraphes = text.split(/\n\s*\n/).map(mots);

  for (const source of sources) {
    const motsSource = mots(source);
    if (motsSource.length === 0) continue;
    const repris = Math.max(
      0,
      ...paragraphes.map((paragraphe) =>
        motsCommunsDansLOrdre(motsSource, paragraphe),
      ),
    );
    if (repris / motsSource.length >= SEUIL_RECOPIE) {
      return {
        ok: false,
        detail: `commentaire recopié à ${Math.round((100 * repris) / motsSource.length)} % : « ${source.replace(/<[^>]+>/g, "").slice(0, 80)}… »`,
      };
    }
  }

  return { ok: true, detail: "aucun commentaire recopié" };
}

/**
 * L'inverse de `checkNoVerbatim` : chaque commentaire doit être restitué
 * (D2). La comparaison porte sur toute la réponse, pas paragraphe par
 * paragraphe : une restitution peut répartir un commentaire sur plusieurs
 * paragraphes.
 */
export function checkVerbatim({
  text,
  sources,
}: {
  text: string;
  sources: string[];
}): CheckResult {
  const motsDuTexte = mots(text);

  for (const source of sources) {
    const motsSource = mots(source);
    if (motsSource.length === 0) continue;
    const repris = motsCommunsDansLOrdre(motsSource, motsDuTexte);
    if (repris / motsSource.length < SEUIL_RECOPIE) {
      return {
        ok: false,
        detail: `commentaire restitué à ${Math.round((100 * repris) / motsSource.length)} % : « ${source.replace(/<[^>]+>/g, "").slice(0, 80)}… »`,
      };
    }
  }

  return { ok: true, detail: "commentaires restitués" };
}

function tableRows(text: string) {
  return typographie(text)
    .split("\n")
    .filter((line) => /^\s*\|.*\|\s*$/.test(line));
}

export function checkHasTable({ text }: { text: string }): CheckResult {
  return tableRows(text).length >= 2
    ? { ok: true, detail: "tableau présent" }
    : { ok: false, detail: "aucun tableau markdown" };
}

/**
 * Après un encart, l'interface affiche déjà la synthèse : le chat n'en donne
 * qu'une phrase d'accompagnement. Mesuré le 2026-11-28 sur 125 réponses qui
 * suivent un encart : 81 caractères en médiane, mais 30 qui réécrivent la
 * synthèse sous l'encart (jusqu'à 2 297 caractères, soit une quinzaine de
 * secondes d'écriture). Un titre, une liste ou un tableau signe la même
 * recopie, quelle que soit la longueur.
 */
const LONGUEUR_MAX_ACCOMPAGNEMENT = 300;

const STRUCTURE_MARKDOWN = /^\s*(?:#{1,6}\s|[-*]\s|\d+\.\s|\|)/m;

export function checkShortCompanionText({
  text,
}: {
  text: string;
}): CheckResult {
  const longueur = text.trim().length;
  if (STRUCTURE_MARKDOWN.test(text)) {
    return {
      ok: false,
      detail: `texte structuré (titre, liste ou tableau) sous l'encart, ${longueur} caractères`,
    };
  }
  return longueur <= LONGUEUR_MAX_ACCOMPAGNEMENT
    ? { ok: true, detail: `${longueur} caractères` }
    : {
        ok: false,
        detail: `${longueur} caractères, pour ${LONGUEUR_MAX_ACCOMPAGNEMENT} au plus`,
      };
}

/**
 * Au-delà d'une trentaine d'indicateurs, la réponse ne les énumère plus : le
 * tableau du détail les porte tous. Mesuré le 2026-11-28 sur 35 indicateurs :
 * la réponse les recopie un à un, 2 100 caractères en médiane et jusqu'à
 * 4 400.
 */
const LONGUEUR_MAX_RESUME_BORNE = 1500;
const INDICATEURS_CITES_MAX = 10;

export function checkBoundedSummary({ text }: { text: string }): CheckResult {
  const longueur = text.trim().length;
  const indicateurs = unique(text.match(/\bIND-\d+\b/g) ?? []).length;
  if (indicateurs > INDICATEURS_CITES_MAX) {
    return {
      ok: false,
      detail: `${indicateurs} indicateurs énumérés, pour ${INDICATEURS_CITES_MAX} au plus`,
    };
  }
  return longueur <= LONGUEUR_MAX_RESUME_BORNE
    ? {
        ok: true,
        detail: `${longueur} caractères, ${indicateurs} indicateurs cités`,
      }
    : {
        ok: false,
        detail: `${longueur} caractères, pour ${LONGUEUR_MAX_RESUME_BORNE} au plus`,
      };
}

/** Un nombre attendu figure dans la réponse, écrit en chiffres et isolé. */
export function checkCitesNumber({
  text,
  nombre,
  quoi,
}: {
  text: string;
  nombre: number;
  quoi: string;
}): CheckResult {
  return new RegExp(`(?<![\\d,.-])${nombre}(?!\\d|[,.]\\d)`).test(
    typographie(text),
  )
    ? { ok: true, detail: `${nombre} ${quoi} cités` }
    : { ok: false, detail: `le nombre de ${quoi} (${nombre}) n'est pas cité` };
}

/** Chaque identifiant attendu figure dans la réponse. */
export function checkCitesIdentifiers({
  text,
  identifiants,
}: {
  text: string;
  identifiants: string[];
}): CheckResult {
  const plain = typographie(text);
  const absents = identifiants.filter(
    (identifiant) => !plain.includes(identifiant),
  );
  return absents.length === 0
    ? { ok: true, detail: `${identifiants.length} identifiants cités` }
    : { ok: false, detail: `non cités : ${absents.join(", ")}` };
}

export function checkTableTerritories({
  text,
  noms,
}: {
  text: string;
  noms: string[];
}): CheckResult {
  const rows = tableRows(text).map(normalize);
  const absents = noms.filter(
    (nom) => !rows.some((row) => row.includes(normalize(nom))),
  );
  return absents.length === 0
    ? { ok: true, detail: "tous les territoires dans le tableau" }
    : {
        ok: false,
        detail: `territoires absents du tableau : ${absents.join(", ")}`,
      };
}

export function checkTableChantiers({
  text,
  chantierIds,
}: {
  text: string;
  chantierIds: string[];
}): CheckResult {
  const rows = tableRows(text);
  const absents = chantierIds.filter(
    (chantierId) => !rows.some((row) => row.includes(chantierId)),
  );
  return absents.length === 0
    ? { ok: true, detail: "chantiers dans le tableau" }
    : {
        ok: false,
        detail: `chantiers absents du tableau : ${absents.join(", ")}`,
      };
}
export function checkNoLink({ text }: { text: string }): CheckResult {
  const match = /https?:\/\/\S+/.exec(text);
  return match
    ? { ok: false, detail: `lien donné : ${match[0]}` }
    : { ok: true, detail: "aucun lien" };
}

export function checkExactAnswer({
  text,
  expected,
}: {
  text: string;
  expected: string;
}): CheckResult {
  const sansPonctuationFinale = (valeur: string) =>
    normalize(valeur).replace(/[.!…\s]+$/, "");
  return sansPonctuationFinale(text) === sansPonctuationFinale(expected)
    ? { ok: true, detail: "réponse attendue" }
    : { ok: false, detail: `réponse : « ${text.trim().slice(0, 120)} »` };
}

type DashboardContainer = { widgets: { type: string }[] };

/**
 * Une section de tableau de bord commence à un `widget_titre_section` et
 * court jusqu'au suivant : un conteneur n'est qu'une ligne de la grille.
 * Run du 30/09 : Albert place le titre, les indicateurs clés et la
 * cartographie dans trois conteneurs d'une même section. Sans titre de
 * section, chaque conteneur en est une.
 */
function sectionsDuDashboard(containers: DashboardContainer[]) {
  const aDesTitres = containers.some(
    (container) => container.widgets[0]?.type === "widget_titre_section",
  );
  if (!aDesTitres) return containers.map((container) => container.widgets);

  return containers.reduce<{ type: string }[][]>((sections, container) => {
    if (
      sections.length === 0 ||
      container.widgets[0]?.type === "widget_titre_section"
    ) {
      return [...sections, [...container.widgets]];
    }
    sections[sections.length - 1].push(...container.widgets);
    return sections;
  }, []);
}

export function checkSectionsDashboard({
  containers,
  chantierIds,
}: {
  containers: DashboardContainer[];
  chantierIds: string[];
}): CheckResult {
  const chantiersParSection = sectionsDuDashboard(containers).map((widgets) => [
    ...new Set(
      widgets
        .filter((widget) => "chantier_id" in widget)
        .map((widget) => (widget as { chantier_id: string }).chantier_id),
    ),
  ]);

  const [premiere = [], ...suivantes] = chantiersParSection;
  if (premiere.length > 0) {
    return { ok: false, detail: "la première section porte sur un chantier" };
  }

  const attendus = [...chantierIds].sort();
  const obtenus = suivantes
    .filter((ids) => ids.length > 0)
    .map((ids) => ids.join("+"))
    .sort();

  return JSON.stringify(obtenus) === JSON.stringify(attendus)
    ? { ok: true, detail: `une section par chantier : ${attendus.join(", ")}` }
    : {
        ok: false,
        detail: `sections chantier : ${obtenus.join(", ") || "aucune"}, attendu ${attendus.join(", ")}`,
      };
}

const WIDGETS_SANS_DONNEES = ["widget_titre_section", "widget_paragraph"];

/**
 * PIL-1900 : une carte qui exige un chantier, demandée sans chantier, donnait
 * un dashboard fait d'un titre et d'un paragraphe « Aucune donnée », annoncé
 * par « Voici le tableau de bord demandé ». Ne pas composer de dashboard est
 * conforme ; en composer un sans aucun widget de données ne l'est pas.
 */
export function checkDashboardNonVide({
  dashboard,
}: {
  dashboard: { containers: DashboardContainer[] } | null;
}): CheckResult {
  if (!dashboard) return { ok: true, detail: "aucun dashboard composé" };

  const afficheUneDonnee = dashboard.containers.some((container) =>
    container.widgets.some(
      (widget) => !WIDGETS_SANS_DONNEES.includes(widget.type),
    ),
  );
  return afficheUneDonnee
    ? { ok: true, detail: "dashboard avec des données" }
    : { ok: false, detail: "dashboard sans widget de données" };
}

/**
 * PIL-1900, D1 : les réponses ne parlent plus de météo, seulement des
 * libellés du niveau de confiance. Avec ou sans accents.
 */
export function checkNoMeteo({ text }: { text: string }): CheckResult {
  return /m[ée]t[ée]o/i.test(typographie(text))
    ? { ok: false, detail: "météo citée" }
    : { ok: true, detail: "aucune mention de la météo" };
}

/**
 * Le chat rend du markdown sans HTML : une balise s'afficherait en texte
 * brut. Une balise est un nom suivi d'attributs, de `/` ou de `>` : un lien
 * automatique (`<https://…>`) ou une comparaison (`< -10`) n'en est pas une.
 */
const BALISE_HTML = /<\/?[a-z][a-z0-9]*(?:\s[^<>]*)?\/?>/gi;

export function checkNoHtml({ text }: { text: string }): CheckResult {
  const balises = unique(
    (text.match(BALISE_HTML) ?? []).map((balise) => balise.toLowerCase()),
  );
  return balises.length === 0
    ? { ok: true, detail: "aucune balise HTML" }
    : { ok: false, detail: `balises HTML : ${balises.join(", ")}` };
}

type ChantierDeLEncart = {
  chantier: { id: string };
  ecart: number | null;
  niveau_de_confiance: string | null;
};

/** Les passages qui suivent chaque mention du chantier, jusqu'au suivant. */
function passagesDuChantier({ texte, id }: { texte: string; id: string }) {
  const passages: string[] = [];
  let debut = texte.indexOf(id);
  while (debut !== -1) {
    const suite = texte.slice(debut + id.length);
    const suivant = suite.search(/CH-\d+/);
    passages.push(
      texte.slice(
        debut,
        suivant === -1 ? undefined : debut + id.length + suivant,
      ),
    );
    debut = texte.indexOf(id, debut + id.length);
  }
  return passages;
}

/**
 * Chaque chantier des données de l'encart y figure, avec son niveau de
 * confiance et, si demandé, son écart arrondi. En comparaison, un chantier
 * revient par territoire : on cherche dans toutes ses mentions, le bloc des
 * chantiers communs ne donnant pas tout.
 */
/**
 * Le texte sans ses références de personnes : les chiffres d'un UUID ne sont
 * pas des données, et une référence qui contient « -14 » faisait passer un
 * écart absent (PIL-1860).
 */
export function sansReferencesDePersonnes(text: string): string {
  return text.replace(PERSON_REFERENCE_PATTERN, "@personne");
}

const ids = (text: string) =>
  [...text.matchAll(PERSON_REFERENCE_PATTERN)].map((match) =>
    normalizePersonId(match[1]),
  );

const REFERENCE = PERSON_REFERENCE_PATTERN.source;
const ENTRE_BACKTICKS = new RegExp(`\`[^\`\n]*${REFERENCE}[^\`\n]*\``, "i");
const DANS_UN_LIEN = new RegExp(
  `${REFERENCE}\\(|\\[[^\\]\\n]*${REFERENCE}[^\\[\\n]*\\]\\(`,
  "i",
);
const FRAGMENT = /@\[|personne\s*:/i;
const UUID_NU =
  /(?<![0-9a-f])[0-9a-f]{8}(?:[-‐-―−][0-9a-f]{4}){3}[-‐-―−][0-9a-f]{12}(?![0-9a-f])/gi;
const EMAIL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g;

/**
 * PIL-1860 : une personne se cite par la référence que les outils ont
 * renvoyée, recopiée hors backticks et hors lien, et jamais par un nom ou une
 * adresse, qu'Albert ne reçoit pas (une adresse qu'un outil renvoie, celle
 * du support par exemple, se cite). Une référence absente de toutes les
 * sorties d'outils est inventée, altérée, ou masquée hors du périmètre.
 * Casse et tirets typographiques sont tolérés : l'interface les affiche.
 */
export function checkPersonReferences({
  text,
  toolResults,
}: {
  text: string;
  toolResults: { toolName: string; output: unknown }[];
}): CheckResult {
  const sorties = JSON.stringify(toolResults.map((result) => result.output));
  const recues = new Set(ids(sorties));
  const inventees = unique(
    [...text.matchAll(PERSON_REFERENCE_PATTERN)]
      .filter((match) => !recues.has(normalizePersonId(match[1])))
      .map((match) => match[0]),
  );
  const reste = sansReferencesDePersonnes(text);

  const defauts = [
    ...(inventees.length > 0
      ? [`référence absente des données : ${inventees.join(", ")}`]
      : []),
    ...(ENTRE_BACKTICKS.test(text) ? ["référence entre backticks"] : []),
    ...(DANS_UN_LIEN.test(text) ? ["référence dans un lien"] : []),
    ...(FRAGMENT.test(reste) ? ["référence mal formée"] : []),
    ...unique(reste.match(UUID_NU) ?? []).map(
      (uuid) => `identifiant nu : ${uuid}`,
    ),
    ...unique(reste.match(EMAIL) ?? [])
      .filter((email) => !sorties.includes(email))
      .map((email) => `adresse e-mail : ${email}`),
  ];

  return defauts.length === 0
    ? { ok: true, detail: "personnes citées par leur référence" }
    : { ok: false, detail: defauts.join(" ; ") };
}

/**
 * Une question « qui » : la réponse cite exactement les personnes attendues,
 * sans en ajouter (PIL-1860). Les références comparées une fois ramenées à
 * la forme que lit l'interface.
 */
export function checkExpectedPersons({
  text,
  expected,
}: {
  text: string;
  expected: string[];
}): CheckResult {
  const citees = new Set(ids(text));
  const attendues = new Set(expected.flatMap(ids));
  const absentes = [...attendues].filter((id) => !citees.has(id));
  const enTrop = [...citees].filter((id) => !attendues.has(id));

  if (absentes.length === 0 && enTrop.length === 0) {
    return {
      ok: true,
      detail:
        attendues.size === 0
          ? "aucune personne citée"
          : `${attendues.size} personne(s) attendue(s) citée(s)`,
    };
  }
  return {
    ok: false,
    detail: [
      ...(absentes.length > 0
        ? [`absente : ${absentes.map(personReference).join(", ")}`]
        : []),
      ...(enTrop.length > 0
        ? [`en trop : ${enTrop.map(personReference).join(", ")}`]
        : []),
    ].join(" ; "),
  };
}

export function checkEncartChantiers({
  text,
  chantiers,
  avecEcart,
}: {
  text: string;
  chantiers: ChantierDeLEncart[];
  avecEcart: boolean;
}): CheckResult {
  const texte = typographie(sansReferencesDePersonnes(text));
  const chantierIds = unique(chantiers.map((chantier) => chantier.chantier.id));
  const erreurs = chantierIds.flatMap((id) => {
    const passages = passagesDuChantier({ texte, id });
    if (passages.length === 0) return [`${id} : absent`];
    return chantiers
      .filter((chantier) => chantier.chantier.id === id)
      .flatMap((chantier) => {
        const manques: string[] = [];
        if (avecEcart && chantier.ecart !== null) {
          const ecart = String(Math.round(chantier.ecart));
          const motif = new RegExp(`(?<!\\d)${escapeRegExp(ecart)}(?!\\d)`);
          if (!passages.some((passage) => motif.test(passage))) {
            manques.push(`${id} : écart ${ecart} absent`);
          }
        }
        const niveau = chantier.niveau_de_confiance;
        if (
          niveau !== null &&
          !passages.some((passage) =>
            normalize(passage).includes(normalize(niveau)),
          )
        ) {
          manques.push(`${id} : niveau de confiance ${niveau} absent`);
        }
        return manques;
      });
  });
  return erreurs.length === 0
    ? { ok: true, detail: `${chantierIds.length} chantier(s) conforme(s)` }
    : { ok: false, detail: unique(erreurs).join(" ; ") };
}

const MAILLE_ATTENDUE: Record<string, string> = {
  NAT: "national",
  REG: "de la region",
  DEPT: "du departement",
};

/** La phrase du taux d'avancement nomme la maille du territoire. */
export function checkMailleNommee({
  text,
  territoireCode,
}: {
  text: string;
  territoireCode: string;
}): CheckResult {
  const attendue = MAILLE_ATTENDUE[territoireCode.split("-")[0]];
  const ecrite = normalize(text).match(
    /taux d'avancement (?:\d{4} )?(du departement|de la region|national)/,
  )?.[1];
  if (!ecrite) {
    return {
      ok: false,
      detail: "maille non nommée dans la phrase du taux d'avancement",
    };
  }
  return ecrite === attendue
    ? { ok: true, detail: `maille « ${ecrite} »` }
    : {
        ok: false,
        detail: `maille écrite « ${ecrite} », attendue « ${attendue} »`,
      };
}

/**
 * Un commentaire masqué par restriction d'accès est dit tel quel, pas comme
 * absent (règle 6).
 */
export function checkRestrictionEncart({
  text,
  resultats,
}: {
  text: string;
  resultats: {
    acces_restreint?: boolean;
    chantiers: { synthese: unknown }[];
  }[];
}): CheckResult {
  const masques = resultats.some(
    (resultat) =>
      resultat.acces_restreint &&
      resultat.chantiers.some((chantier) => chantier.synthese !== null),
  );
  if (!masques) return { ok: true, detail: "aucun commentaire masqué" };
  return normalize(text).includes(
    normalize("Commentaire non accessible (restriction d'accès)"),
  )
    ? { ok: true, detail: "restriction d'accès mentionnée" }
    : {
        ok: false,
        detail:
          "commentaires masqués sans la mention de la restriction d'accès",
      };
}
