import type { JSONValue } from "ai";
import type { GetPersonnesResult } from "@/server/albert/queries/GetPersonnesQuery";
import { personReference } from "@/shared/personne/personReference";
import type { Perimetre } from "@/server/albert/domain/Perimetre";
import type { ClarifyWithChoicesOutput } from "@/server/albert/tools/clarifyWithChoices";

export const ROLES_PERSONNES = [
  "directeurs_projet",
  "responsables_locaux",
  "coordinateurs_territoriaux",
] as const;

export type RolePersonne = (typeof ROLES_PERSONNES)[number];

/**
 * Au-delà, l'interface affiche le tableau et le modèle n'en lit que les
 * totaux : écrire une référence lui coûte une quarantaine de tokens, et 220
 * responsables locaux dépassaient le plafond d'une étape.
 */
export const MAX_PERSONNES_ECRITES = 10;

/** Le tableau affiché est borné : tous les chantiers sur tous les territoires font 20 000 lignes. */
export const MAX_LIGNES_PERSONNES = 800;

const MAX_SANS_PERSONNE = 30;

type ChantierCite = { id: string; nom: string };
type TerritoireCite = { code: string; nom: string; maille: "REG" | "DEPT" };

/** Ce à quoi un rôle se rattache : un chantier, un territoire, ou les deux. */
type Rattachement = {
  role: RolePersonne;
  chantier?: ChantierCite;
  territoire?: TerritoireCite;
};

export type LignePersonnes = Rattachement & {
  /** Les références des personnes, que l'interface remplace par leur nom. */
  personnes: string[];
};

export type TotauxPersonnes = {
  role: RolePersonne;
  personnes: number;
  /** Absent pour un rôle que le chantier ne porte pas. */
  chantiers?: number;
  /** Absent pour un rôle que le territoire ne porte pas. */
  territoires?: number;
};

export type GetPersonnesOutput = {
  lignes: LignePersonnes[];
  /** true : l'interface affiche le tableau, le modèle n'en lit que les totaux. */
  tableau: boolean;
  totaux: TotauxPersonnes[];
  /** Ce qui n'a personne de renseigné pour le rôle, borné. */
  sans_personne: Rattachement[];
  sans_personne_total?: number;
  /** Le nombre de lignes avant la borne du tableau. */
  lignes_total?: number;
  territoires_hors_acces?: string[];
  chantiers_hors_acces?: string[];
  acces_refuse?: true;
  /** La demande dit « les responsables » sans préciser lesquels : l'interface fait choisir. */
  clarification?: ClarifyWithChoicesOutput;
};

const references = (ids: string[]) => [...new Set(ids)].map(personReference);

const citer = (territoire: {
  code: string;
  nom: string;
  maille: string;
}): TerritoireCite => ({
  code: territoire.code,
  nom: territoire.nom,
  maille: territoire.maille === "REG" ? "REG" : "DEPT",
});

/**
 * Les lignes du résultat, rôle par rôle, et ce qui n'a personne. Les
 * coordinateurs territoriaux sont ceux du territoire, quel que soit le
 * chantier : une ligne par territoire, comme dans l'Annuaire.
 */
export function composerLignes({
  roles,
  result,
  chantiersNommes,
}: {
  roles: RolePersonne[];
  result: GetPersonnesResult;
  /** Sans chantier nommé, l'absence d'un responsable local sur chacun des chantiers d'un territoire n'est pas une information. */
  chantiersNommes: boolean;
}): { lignes: LignePersonnes[]; sansPersonne: Rattachement[] } {
  const chantierParId = new Map(
    result.chantiers.map((chantier) => [
      chantier.id,
      { id: chantier.id, nom: chantier.nom },
    ]),
  );
  const territoires = result.territoires.filter(
    (territoire) => territoire.maille !== "NAT",
  );

  const parRole: Record<RolePersonne, () => LignePersonnes[]> = {
    directeurs_projet: () =>
      result.chantiers.map((chantier) => ({
        role: "directeurs_projet",
        chantier: { id: chantier.id, nom: chantier.nom },
        personnes: references(chantier.directeursProjetIds),
      })),
    responsables_locaux: () =>
      territoires.flatMap((territoire) =>
        result.affectations
          .filter(
            (affectation) =>
              affectation.territoireCode === territoire.code &&
              (affectation.responsablesLocauxIds.length > 0 ||
                (chantiersNommes && affectation.estApplicable)),
          )
          .flatMap((affectation) => {
            const chantier = chantierParId.get(affectation.chantierId);
            return chantier
              ? [
                  {
                    role: "responsables_locaux" as const,
                    chantier,
                    territoire: citer(territoire),
                    personnes: references(affectation.responsablesLocauxIds),
                  },
                ]
              : [];
          }),
      ),
    coordinateurs_territoriaux: () =>
      territoires.flatMap((territoire) => {
        const duTerritoire = result.affectations.filter(
          (affectation) => affectation.territoireCode === territoire.code,
        );
        return duTerritoire.length > 0
          ? [
              {
                role: "coordinateurs_territoriaux" as const,
                territoire: citer(territoire),
                personnes: references(
                  duTerritoire.flatMap(
                    (affectation) => affectation.coordinateursTerritoriauxIds,
                  ),
                ),
              },
            ]
          : [];
      }),
  };

  const toutes = ROLES_PERSONNES.filter((role) => roles.includes(role)).flatMap(
    (role) => parRole[role](),
  );

  return {
    lignes: toutes.filter((ligne) => ligne.personnes.length > 0),
    sansPersonne: toutes
      .filter((ligne) => ligne.personnes.length === 0)
      .map(({ role, chantier, territoire }) => ({
        role,
        ...(chantier && { chantier }),
        ...(territoire && { territoire }),
      })),
  };
}

const MAX_TERRITOIRES_NOMMES = 3;

/** Ce sur quoi porte la demande, repris dans chaque choix : « du CH-012 (Bretagne) ». */
function objetDeLaDemande({
  chantierIds,
  perimetre,
  territoires,
}: {
  chantierIds: string[];
  perimetre: Perimetre | undefined;
  territoires: { code: string; nom: string }[];
}): string {
  const chantiers = [...new Set(chantierIds)];
  const nomDe = (code: string) =>
    territoires.find((territoire) => territoire.code === code)?.nom ?? code;
  const lieu = (() => {
    switch (perimetre?.type) {
      case "SELECTION": {
        const codes = [...new Set(perimetre.territoire_codes)];
        return codes.length > MAX_TERRITOIRES_NOMMES
          ? `${codes.length} territoires`
          : codes.map(nomDe).join(", ");
      }
      case "REGION_ET_SES_DEPARTEMENTS":
        return `${nomDe(perimetre.region_code)} et ses départements`;
      case "HABILITATION_REGION":
        return "toutes les régions";
      case "HABILITATION_DEPARTEMENT":
        return "tous les départements";
      case "FRANCE_ET_SES_REGIONS":
        return "la France et ses régions";
      case "HABILITATION_TERRITOIRE":
      case undefined:
        return "";
    }
  })();

  return [
    chantiers.length === 1
      ? ` du ${chantiers[0]}`
      : chantiers.length > 1
        ? ` des ${chantiers.join(", ")}`
        : "",
    lieu ? ` (${lieu})` : "",
  ].join("");
}

/** Les deux seuls choix devant « les responsables » : tous les rôles, ou les responsables locaux. */
export function clarificationResponsables(params: {
  chantierIds: string[];
  perimetre: Perimetre | undefined;
  territoires: { code: string; nom: string }[];
}): GetPersonnesOutput {
  const objet = objetDeLaDemande(params);
  const choix = (label: string) => ({ label, value: label });
  return {
    ...sortiePersonnes({ lignes: [], sansPersonne: [] }),
    clarification: {
      question: `De quels responsables${objet} parlez-vous ?`,
      choices: [
        choix(
          `Tous les responsables${objet} : directeurs de projet, responsables locaux et coordinateurs territoriaux`,
        ),
        choix(`Les responsables locaux${objet}`),
      ],
    },
  };
}

const compter = (valeurs: (string | undefined)[]) =>
  new Set(valeurs.filter((valeur) => valeur !== undefined)).size;

const totauxDesLignes = (lignes: LignePersonnes[]): TotauxPersonnes[] =>
  ROLES_PERSONNES.flatMap((role) => {
    const duRole = lignes.filter((ligne) => ligne.role === role);
    const chantiers = compter(duRole.map((ligne) => ligne.chantier?.id));
    const territoires = compter(duRole.map((ligne) => ligne.territoire?.code));
    return duRole.length > 0
      ? [
          {
            role,
            personnes: compter(duRole.flatMap((ligne) => ligne.personnes)),
            ...(chantiers > 0 && { chantiers }),
            ...(territoires > 0 && { territoires }),
          },
        ]
      : [];
  });

export function sortiePersonnes({
  lignes,
  sansPersonne,
}: {
  lignes: LignePersonnes[];
  sansPersonne: Rattachement[];
}): GetPersonnesOutput {
  return {
    lignes: lignes.slice(0, MAX_LIGNES_PERSONNES),
    tableau:
      compter(lignes.flatMap((ligne) => ligne.personnes)) >
      MAX_PERSONNES_ECRITES,
    totaux: totauxDesLignes(lignes),
    sans_personne: sansPersonne.slice(0, MAX_SANS_PERSONNE),
    ...(sansPersonne.length > MAX_SANS_PERSONNE && {
      sans_personne_total: sansPersonne.length,
    }),
    ...(lignes.length > MAX_LIGNES_PERSONNES && {
      lignes_total: lignes.length,
    }),
  };
}

/**
 * Devant une liste courte de personnes, le modèle y cherchait le nom proposé
 * par l'utilisateur (« Jean Dupont ne figure pas parmi ces deux personnes »,
 * 3 essais sur 3), ou parlait de « la personne identifiée par le référentiel ».
 */
const PERSONNES_CITEES_INSTRUCTION =
  "Tu ne connais le nom d'aucune de ces personnes : cite-les en recopiant leur référence là où tu écrirais leur nom, sans parler de référence. Si l'utilisateur propose un nom, ne le confirme pas, ne l'infirme pas et ne le reprends pas.";

const TABLEAU_AFFICHE_INSTRUCTION =
  "Le tableau de ces personnes, avec leur nom, est déjà affiché à l'utilisateur sous ta réponse. Ta réponse tient en une ou deux phrases : elle dit ce que le tableau contient à partir des totaux, et ce qui n'a personne de renseigné. Ne liste aucune personne et n'écris aucune référence. Pour citer une personne précise, rappelle get_personnes sur son seul territoire.";

const PRECISION_DEMANDEE_INSTRUCTION =
  "Les choix sont affichés à l'utilisateur, et ta réponse s'arrête là. À son message suivant, il répond par l'un des choix : rappelle alors get_personnes avec les rôles qu'il nomme, les trois rôles pour « tous les responsables », responsables_locaux pour « les responsables locaux ».";

const TABLEAU_TRONQUE_INSTRUCTION =
  "Le tableau est coupé à ses premières lignes : dis-le, et propose de préciser un chantier ou un territoire.";

// « Les départements bretons » se lit avec la région et ses départements : la
// maille permet de n'en garder que les départements.
const LIBELLES_MAILLE = { REG: "région", DEPT: "département" } as const;

const rattachementPourLeModele = ({
  role,
  chantier,
  territoire,
}: Rattachement) => ({
  role,
  ...(chantier && { chantier: `${chantier.id} — ${chantier.nom}` }),
  ...(territoire && {
    territoire: territoire.nom,
    maille: LIBELLES_MAILLE[territoire.maille],
  }),
});

/**
 * Ce que le modèle lit. Jusqu'à dix personnes, les lignes et leurs
 * références : il les cite dans sa réponse. Au-delà, les totaux seulement :
 * l'interface affiche le tableau à sa place.
 */
export function personnesVersModele({
  output,
}: {
  output: GetPersonnesOutput;
}): { type: "json"; value: JSONValue } {
  if (output.clarification) {
    return {
      type: "json",
      value: {
        precision_demandee: true,
        consigne: PRECISION_DEMANDEE_INSTRUCTION,
      },
    };
  }

  const {
    lignes,
    tableau,
    totaux,
    sans_personne,
    lignes_total,
    ...champsAcces
  } = output;
  const sansPersonne = sans_personne.map(rattachementPourLeModele);

  if (!tableau) {
    return {
      type: "json",
      value: {
        ...(lignes.length > 0 && { consigne: PERSONNES_CITEES_INSTRUCTION }),
        lignes: lignes.map((ligne) => ({
          ...rattachementPourLeModele(ligne),
          personnes: ligne.personnes,
        })),
        sans_personne: sansPersonne,
        ...champsAcces,
      },
    };
  }

  return {
    type: "json",
    value: {
      tableau_affiche: true,
      consigne: [
        TABLEAU_AFFICHE_INSTRUCTION,
        ...(lignes_total === undefined ? [] : [TABLEAU_TRONQUE_INSTRUCTION]),
      ].join(" "),
      totaux,
      ...(lignes_total !== undefined && {
        lignes_affichees: lignes.length,
        lignes_total,
      }),
      sans_personne: sansPersonne,
      ...champsAcces,
    },
  };
}
