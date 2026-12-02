import { z } from "zod";
import {
  designationMaille,
  libelleOuAbsence,
} from "@/server/albert/tools/libelles";
import { Albert } from "@/server/albert/Albert";
import type { TerritoireResolver } from "@/server/albert/domain/TerritoireResolver";
import type { Perimetre } from "@/server/albert/domain/Perimetre";
import {
  collecterChantiers,
  type ChantiersCollectes,
} from "@/server/albert/tools/collecteChantiers";
import {
  collecterTauxAvancement,
  type GetTauxAvancementTerritoireResult,
} from "@/server/albert/tools/getTauxAvancementTerritoire";
import type {
  GetChantierIndicateursQuery,
  GetChantierIndicateursResult,
} from "@/server/chantiers/query/GetChantierIndicateursQuery";
import type { GetChantiersQuery } from "@/server/chantiers/query/GetChantiersQuery";
import type { GetTerritoiresIdentiteQuery } from "@/server/chantiers/query/GetTerritoiresIdentiteQuery";
import type { Habilitations } from "@/shared/utilisateur/habilitation/Habilitation.interface";
import type { DonneesEncartChantier } from "@/server/albert/tools/encartChantier";
import { ENCART_SHOWN_INSTRUCTION } from "@/server/albert/tools/encartInstructions";
import { abridgedText, isLargeResult } from "@/server/albert/tools/largeResult";
import { personIdsIn } from "@/shared/personne/personReference";
import { withConcurrency } from "@/utils/withConcurrency";

/** Ce que l'outil a collecté et passé au sous-agent de rédaction. */
export type DonneesEncart = {
  taux: GetTauxAvancementTerritoireResult[];
  chantiers_en_retard: ChantiersCollectes;
  chantiers_en_difficulte: ChantiersCollectes;
  /** Les indicateurs des chantiers des deux vues, quand la demande les cite. */
  indicateurs?: GetChantierIndicateursResult[];
};

/** L'état commun aux encarts, quel que soit leur type. */
type EtatEncart = {
  jalon: number;
  /** L'instant de rédaction (ISO 8601) : le navigateur l'affiche dans son fuseau. */
  date_redaction: string;
  markdown: string;
  termine: boolean;
  acces_refuse?: true;
  /** Pendant la rédaction : les personnes que le texte peut citer, à résoudre sans attendre leur référence. */
  personnes?: string[];
};

/**
 * Un état de l'encart de synthèse ou de comparaison de territoires
 * (PIL-1900). L'outil en renvoie un à chaque morceau rédigé : l'interface
 * remplit l'encart au fil de la rédaction.
 */
export type EncartTerritorialOutput = EtatEncart & {
  type: "synthese" | "comparaison";
  /** Seulement dans le dernier état : les données lues par le juge des evals. */
  donnees?: DonneesEncart;
};

/** Un état de l'encart de synthèse d'un chantier sur un territoire (PIL-1966). */
export type EncartChantierOutput = EtatEncart & {
  type: "synthese_chantier";
  /** Seulement dans le dernier état : les données lues par le juge des evals. */
  donnees?: DonneesEncartChantier;
};

export type EncartOutput = EncartTerritorialOutput | EncartChantierOutput;

/**
 * L'écart tel que l'encart l'écrit, signe compris : le sous-agent recopie une
 * chaîne mieux qu'il ne reformate un nombre (il écrivait « 22 points » pour
 * −22, mesure de l'étape 4).
 */
export function ecartPourLeSousAgent({
  ecart,
}: {
  ecart: number | null;
}): string {
  if (ecart === null) return "écart non calculé";
  const arrondi = Math.round(ecart);
  const signe = arrondi < 0 ? "−" : arrondi > 0 ? "+" : "";
  const points = Math.abs(arrondi) > 1 ? "points" : "point";
  return `${signe}${Math.abs(arrondi)} ${points}`;
}

const nombre = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 2 });

// L'unité « pourcentage » s'écrit « % », comme dans les fiches indicateurs de PILOTE
const uniteAffichee = (unite: string | null): string | null =>
  unite?.toLocaleLowerCase() === "pourcentage" ? "%" : unite;

const valeurPourLeSousAgent = ({
  valeur,
  unite,
}: {
  valeur: number | null;
  unite: string | null;
}): string => {
  const affichee = uniteAffichee(unite);
  return libelleOuAbsence({
    valeur,
    absence: "non renseignée",
    libelle: (nombreAffiche) =>
      `${nombre.format(nombreAffiche)}${affichee ? ` ${affichee}` : ""}`,
  });
};

export const indicateursPourLeSousAgent = (
  indicateurs: GetChantierIndicateursResult["indicateurs"],
) =>
  indicateurs.map((indicateur) => ({
    id: indicateur.indicateur_id,
    nom: indicateur.nom,
    valeur_initiale: valeurPourLeSousAgent({
      valeur: indicateur.valeur_initiale,
      unite: indicateur.unite_mesure,
    }),
    valeur_actuelle: valeurPourLeSousAgent({
      valeur: indicateur.valeur_actuelle,
      unite: indicateur.unite_mesure,
    }),
    valeur_cible: valeurPourLeSousAgent({
      valeur: indicateur.valeur_cible,
      unite: indicateur.unite_mesure,
    }),
    taux_avancement: libelleOuAbsence({
      valeur: indicateur.taux_avancement,
      absence: "non calculé",
      libelle: (taux) => `${Math.round(taux)} %`,
    }),
  }));

const chantierKey = ({
  territoireCode,
  chantierId,
}: {
  territoireCode: string;
  chantierId: string;
}) => `${territoireCode}|${chantierId}`;

/** Les chantiers d'une vue, par territoire : ceux dont la fiche est rédigée. */
const chantiersDeLaVue = (vue: ChantiersCollectes) =>
  new Set(
    vue.resultats.flatMap((resultat) =>
      resultat.chantiers.map((chantier) =>
        chantierKey({
          territoireCode: resultat.territoire_code,
          chantierId: chantier.chantier.id,
        }),
      ),
    ),
  );

const vuePourLeSousAgent = ({
  vue,
  indicateurs,
  dejaPresentes = new Set(),
}: {
  vue: ChantiersCollectes;
  indicateurs?: GetChantierIndicateursResult[];
  /** Les chantiers dont la fiche figure déjà dans la vue précédente. */
  dejaPresentes?: Set<string>;
}) => ({
  // Compté ici et recopié par le sous-agent, qui écrivait parfois 6 pour sept
  // fiches listées (PIL-2106). Un chantier présent sur plusieurs territoires
  // compte une fois.
  nombre_chantiers: new Set(
    vue.resultats.flatMap((resultat) =>
      resultat.chantiers.map((chantier) => chantier.chantier.id),
    ),
  ).size,
  resultats: vue.resultats.map((resultat) => ({
    territoire_code: resultat.territoire_code,
    territoire_nom: resultat.territoire_nom,
    ...(resultat.acces_restreint && { acces_restreint: true }),
    // Un chantier de la vue en fait partie : les drapeaux est_en_retard et
    // est_en_difficulte, forcés à faux hors de l'accès complet, l'induisaient
    // en erreur.
    chantiers: resultat.chantiers.map((chantier) => {
      const identite = {
        id: chantier.chantier.id,
        nom: chantier.chantier.nom,
        ecart: ecartPourLeSousAgent({ ecart: chantier.ecart }),
        niveau_de_confiance: chantier.niveau_de_confiance,
      };
      if (
        dejaPresentes.has(
          chantierKey({
            territoireCode: resultat.territoire_code,
            chantierId: chantier.chantier.id,
          }),
        )
      ) {
        return { ...identite, deja_presente_en_retard: true };
      }
      return {
        ...identite,
        tendance: chantier.tendance,
        commentaire_de_synthese: chantier.synthese?.commentaire ?? null,
        auteur_synthese: chantier.synthese?.auteur ?? null,
        directeurs_projet: chantier.chantier.directeurs_projet,
        responsables_locaux: chantier.responsables_locaux,
        coordinateurs_territoriaux: chantier.coordinateurs_territoriaux,
        ...(indicateurs && {
          indicateurs: indicateursPourLeSousAgent(
            indicateurs.find(
              (indicateursDuChantier) =>
                indicateursDuChantier.territoire_code ===
                  resultat.territoire_code &&
                indicateursDuChantier.chantier_id === chantier.chantier.id,
            )?.indicateurs ?? [],
          ),
        }),
      };
    }),
  })),
  ...(vue.non_applicable && { non_applicable: vue.non_applicable }),
});

const MAILLE_DANS_LA_PHRASE_DU_TAUX: Record<string, string> = {
  national: "national",
  région: "de la région",
  département: "du département",
};

/**
 * La maille telle que la phrase du taux l'écrit : le sous-agent la recopie.
 * À lui de l'accorder, il écrivait « du région » huit fois sur neuf une fois
 * son raisonnement abaissé (PIL-2081).
 */
const mailleDuTaux = ({ territoireCode }: { territoireCode: string }) =>
  MAILLE_DANS_LA_PHRASE_DU_TAUX[designationMaille({ territoireCode })];

/** Ce que le sous-agent lit : seulement ce que le gabarit écrit. */
const donneesPourLeSousAgent = (donnees: DonneesEncart) => ({
  taux: donnees.taux.map((taux) => ({
    ...taux,
    maille: mailleDuTaux({ territoireCode: taux.territoire_code }),
  })),
  chantiers_en_retard: vuePourLeSousAgent({
    vue: donnees.chantiers_en_retard,
    indicateurs: donnees.indicateurs,
  }),
  // Un chantier en retard est aussi en difficulté quand son niveau de
  // confiance le dit (PIL-2028) : sa fiche, déjà rédigée, n'est ni renvoyée
  // ni réécrite (PIL-2081).
  chantiers_en_difficulte: vuePourLeSousAgent({
    vue: donnees.chantiers_en_difficulte,
    indicateurs: donnees.indicateurs,
    dejaPresentes: chantiersDeLaVue(donnees.chantiers_en_retard),
  }),
});

/**
 * Les données d'un encart volumineux, sans le texte des commentaires de
 * synthèse longs, que l'encart résume déjà : ce que le modèle principal en
 * relit à chaque étape puis à chaque tour (PIL-2082). Les chiffres et les
 * personnes restent.
 */
const abridgedEncartData = (donnees: DonneesEncart) => {
  const complete = donneesPourLeSousAgent(donnees);
  const abridgeView = (vue: typeof complete.chantiers_en_retard) => ({
    ...vue,
    resultats: vue.resultats.map((resultat) => ({
      ...resultat,
      chantiers: resultat.chantiers.map((chantier) =>
        "commentaire_de_synthese" in chantier &&
        chantier.commentaire_de_synthese !== null
          ? {
              ...chantier,
              commentaire_de_synthese: abridgedText({
                text: chantier.commentaire_de_synthese,
                recall: `appelle get_chantier_commentaires avec chantier_id "${chantier.id}" et types ["synthese_des_resultats"] sur ce territoire`,
              }),
            }
          : chantier,
      ),
    })),
  });
  return {
    ...complete,
    chantiers_en_retard: abridgeView(complete.chantiers_en_retard),
    chantiers_en_difficulte: abridgeView(complete.chantiers_en_difficulte),
  };
};

/**
 * Chaque état renvoie tout le texte rédigé : un état par morceau ferait
 * transiter un volume quadratique. On en envoie au plus un par intervalle.
 */
const INTERVALLE_ENVOI_MS = 150;

export async function* redigerEncart({
  type,
  toolName,
  jalon,
  systemPrompt,
  donnees,
  abortSignal,
  maintenant = new Date(),
}: {
  type: EncartTerritorialOutput["type"];
  toolName: string;
  jalon: number;
  systemPrompt: string;
  donnees: DonneesEncart;
  abortSignal?: AbortSignal;
  maintenant?: Date;
}): AsyncGenerator<EncartTerritorialOutput> {
  // Les deux vues dépendent des mêmes chantiers accessibles ; au national, la
  // vue en retard s'arrête avant le contrôle d'accès.
  const accesRefuse =
    donnees.chantiers_en_retard.acces_refuse === true ||
    donnees.chantiers_en_difficulte.acces_refuse === true;

  for await (const etat of streamerEncart({
    toolName,
    jalon,
    systemPrompt,
    prompt: JSON.stringify(donneesPourLeSousAgent(donnees)),
    accesRefuse,
    abortSignal,
    maintenant,
  })) {
    yield etat.termine && !etat.acces_refuse
      ? { ...etat, type, donnees }
      : { ...etat, type };
  }
}

/**
 * La rédaction d'un encart par le sous-agent, quel que soit son type : un
 * premier état vide, puis le texte au fil de l'eau, puis l'état terminé.
 * Chaque outil y ajoute son type et, au dernier état, ses données.
 */
export async function* streamerEncart({
  toolName,
  jalon,
  systemPrompt,
  prompt,
  accesRefuse,
  abortSignal,
  maintenant = new Date(),
}: {
  /** L'outil qui rédige l'encart : l'appel du sous-agent est enregistré avec le tour. */
  toolName: string;
  jalon: number;
  systemPrompt: string;
  prompt: string;
  accesRefuse: boolean;
  abortSignal?: AbortSignal;
  maintenant?: Date;
}): AsyncGenerator<EtatEncart> {
  const personnes = personIdsIn(prompt);
  const etat = (markdown: string, termine: boolean): EtatEncart => ({
    jalon,
    date_redaction: maintenant.toISOString(),
    markdown,
    termine,
    ...(!termine && personnes.length > 0 && { personnes }),
  });

  if (accesRefuse) {
    yield { ...etat("", true), acces_refuse: true };
    return;
  }

  yield etat("", false);

  let markdown = "";
  let dernierEnvoi = Date.now();
  for await (const morceau of Albert.streamSubagentText({
    toolName,
    systemPrompt,
    prompt,
    abortSignal,
  })) {
    markdown += morceau;
    if (Date.now() - dernierEnvoi >= INTERVALLE_ENVOI_MS) {
      dernierEnvoi = Date.now();
      yield etat(markdown, false);
    }
  }

  yield etat(markdown, true);
}

/**
 * Ce que l'encart couvre, et surtout ce qu'il ne couvre pas : sans ce
 * périmètre explicite, une question de suivi après l'encart partait sur
 * NAT-FR, et une donnée absente de l'encart était annoncée inexistante
 * (PIL-1949).
 */
export const couvertureEncart = ({
  jalon,
  donnees,
  abridged = false,
}: {
  jalon: number;
  donnees: DonneesEncart;
  /** L'encart est volumineux : le modèle n'en relit pas les textes longs. */
  abridged?: boolean;
}) => {
  const territoires = new Map<string, string | null>();
  for (const { territoire_code, territoire_nom } of [
    ...donnees.taux,
    ...donnees.chantiers_en_retard.resultats,
    ...donnees.chantiers_en_difficulte.resultats,
  ]) {
    if (!territoires.has(territoire_code)) {
      territoires.set(territoire_code, territoire_nom);
    }
  }
  const avecIndicateurs = donnees.indicateurs !== undefined;

  return {
    territoires: [...territoires].map(([code, nom]) => ({ code, nom })),
    jalon,
    contient: [
      "taux d'avancement et position face à la médiane",
      abridged
        ? "chantiers en retard et en difficulté : écart, niveau de confiance, tendance, résumé du commentaire de synthèse"
        : "chantiers en retard et en difficulté : écart, niveau de confiance, tendance, commentaire de synthèse",
      ...(avecIndicateurs ? ["valeurs des indicateurs de ces chantiers"] : []),
    ],
    ne_contient_pas: [
      ...(avecIndicateurs ? [] : ["indicateurs"]),
      ...(abridged ? ["texte complet des commentaires de synthèse"] : []),
      "commentaires typés (sur les données, actions, résultats, freins)",
      "objectifs",
      "chantiers ni en retard ni en difficulté",
      "autres territoires, dont les départements d'une région, et autres jalons",
    ],
  };
};

/**
 * Le modèle principal relit le texte de l'encart, son périmètre et les
 * données dont il est tiré. PIL-1900 ne lui rendait que le texte, pour qu'il
 * réponde aux questions de suivi à partir de ce que l'utilisateur a vu : il
 * perdait alors le territoire, et relisait les chiffres dans la prose
 * (PIL-1949).
 *
 * En texte, et non en JSON, et en disant l'encart déjà affiché : rendu en
 * JSON, il était recopié sous l'encart (3 essais sur 3, synthèse avec
 * départements), et la phrase de clarify_with_choices revenait sans choix.
 *
 * Un encart volumineux ne rend pas le texte de ses commentaires de synthèse
 * longs (PIL-2082) : une synthèse de territoire pesait jusqu'à 6 800 tokens,
 * l'essentiel en commentaires que son texte résume déjà.
 */
export const encartVersModele = ({
  output,
}: {
  output: EncartTerritorialOutput;
}): { type: "text"; value: string } => {
  if (output.acces_refuse) {
    return {
      type: "text",
      value: "Accès refusé : l'utilisateur n'a accès à aucun chantier.",
    };
  }
  if (!output.donnees) return { type: "text", value: output.markdown };

  const complete = JSON.stringify(donneesPourLeSousAgent(output.donnees));
  const abridged = isLargeResult({ serialized: complete });
  const couverture = couvertureEncart({
    jalon: output.jalon,
    donnees: output.donnees,
    abridged,
  });
  return {
    type: "text",
    value: `${ENCART_SHOWN_INSTRUCTION}

${output.markdown}

---
Contexte pour les questions suivantes. L'encart ci-dessus est déjà affiché à l'utilisateur : ne le recopie pas. Pour une donnée hors de cette couverture, appelle l'outil correspondant sur ce périmètre.
Couverture : ${JSON.stringify(couverture)}
Données de l'encart : ${abridged ? JSON.stringify(abridgedEncartData(output.donnees)) : complete}`,
  };
};

export const jalonEncartSchema = z
  .number()
  .int()
  .min(2022)
  .max(new Date().getFullYear())
  .describe("Année du jalon (ex: 2024, 2025)");

export type DependancesEncart = {
  getChantiersQuery: GetChantiersQuery;
  territoireResolver: TerritoireResolver;
  getTerritoiresIdentiteQuery: GetTerritoiresIdentiteQuery;
  getChantierIndicateursQuery?: GetChantierIndicateursQuery;
};

// La moitié du pool de connexions d'un conteneur : une lecture par chantier
// signalé, lancées toutes ensemble, faisait attendre les suivantes derrière
// les 8 connexions, où une attente de plus de 5 s est une erreur.
const MAX_PARALLEL_INDICATEUR_READS = 4;

/**
 * Les données d'un encart, collectées comme le feraient
 * `get_taux_avancement_territoire` et `get_chantiers` (vues en retard et en
 * difficulté) : mêmes règles d'accès, mêmes libellés.
 */
export async function collecterDonneesEncart({
  perimetre,
  jalon,
  habilitations,
  getChantiersQuery,
  territoireResolver,
  getTerritoiresIdentiteQuery,
  getChantierIndicateursQuery,
  avecIndicateurs = false,
}: DependancesEncart & {
  perimetre: Perimetre;
  jalon: number;
  habilitations: Habilitations;
  avecIndicateurs?: boolean;
}): Promise<DonneesEncart> {
  const vue = (view: "en_retard" | "en_difficulte") =>
    collecterChantiers({
      input: { perimetre, jalon, view },
      getChantiersQuery,
      territoireResolver,
      territoiresAccessibles: habilitations.lecture.territoires,
      chantiersAccessibles: habilitations.lecture.chantiers,
    });

  const [taux, chantiersEnRetard, chantiersEnDifficulte] = await Promise.all([
    collecterTauxAvancement({
      input: { perimetre, jalon },
      territoireResolver,
      getTerritoiresIdentiteQuery,
      habilitations,
    }),
    vue("en_retard"),
    vue("en_difficulte"),
  ]);

  const donnees: DonneesEncart = {
    taux: taux.resultats,
    chantiers_en_retard: chantiersEnRetard,
    chantiers_en_difficulte: chantiersEnDifficulte,
  };
  if (!avecIndicateurs || !getChantierIndicateursQuery) return donnees;

  // Un chantier en retard et en difficulté figure dans les deux vues.
  const chantiersDesVues = new Map(
    [
      ...donnees.chantiers_en_retard.resultats,
      ...donnees.chantiers_en_difficulte.resultats,
    ].flatMap((resultat) =>
      resultat.chantiers.map((chantier) => [
        `${resultat.territoire_code}|${chantier.chantier.id}`,
        {
          territoireCode: resultat.territoire_code,
          chantierId: chantier.chantier.id,
        },
      ]),
    ),
  );
  const indicateurs = await withConcurrency(
    [...chantiersDesVues.values()].map(
      ({ territoireCode, chantierId }) =>
        () =>
          getChantierIndicateursQuery.execute({
            territoireCode,
            chantierId,
            jalon,
          }),
    ),
    MAX_PARALLEL_INDICATEUR_READS,
  );
  return { ...donnees, indicateurs };
}
