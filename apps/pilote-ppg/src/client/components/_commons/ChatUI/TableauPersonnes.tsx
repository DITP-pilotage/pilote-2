import { pluriel } from "@/client/utils/strings";
import { PersonMention } from "@/components/_commons/ChatUI/persons/PersonMention";
import { Table } from "@/components/shared/Table";
import {
  type GetPersonnesOutput,
  type LignePersonnes,
  type RolePersonne,
  ROLES_PERSONNES,
} from "@/server/albert/tools/sortiePersonnes";
import { personIdsIn } from "@/shared/personne/personReference";

const LIBELLES: Record<
  RolePersonne,
  { titre: string; absence: string; colonnes: ("territoire" | "chantier")[] }
> = {
  directeurs_projet: {
    titre: "Directeurs de projet",
    absence: "Sans directeur de projet renseigné",
    colonnes: ["chantier"],
  },
  responsables_locaux: {
    titre: "Responsables locaux",
    absence: "Sans responsable local renseigné",
    colonnes: ["territoire", "chantier"],
  },
  coordinateurs_territoriaux: {
    titre: "Coordinateurs territoriaux",
    absence: "Sans coordinateur territorial renseigné",
    colonnes: ["territoire"],
  },
};

const CELLULE = "px-3 py-2 md:px-3 md:py-2 align-top text-[13px]/5";

const libelleChantier = (chantier: NonNullable<LignePersonnes["chantier"]>) =>
  `${chantier.id} — ${chantier.nom}`;

const Personnes = ({ references }: { references: string[] }) => (
  <ul className="m-0 flex list-none flex-col gap-0.5 p-0">
    {personIdsIn(references.join(" ")).map((id) => (
      <li className="p-0" key={id}>
        <PersonMention id={id} />
      </li>
    ))}
  </ul>
);

const SectionRole = ({
  role,
  output,
}: {
  role: RolePersonne;
  output: GetPersonnesOutput;
}) => {
  const { titre, absence, colonnes } = LIBELLES[role];
  const lignes = output.lignes.filter((ligne) => ligne.role === role);
  const totaux = output.totaux.find((total) => total.role === role);
  const sansPersonne = output.sans_personne.filter(
    (rattachement) => rattachement.role === role,
  );
  const chantiers = new Set(lignes.map((ligne) => ligne.chantier?.id));
  // Un seul chantier se lit dans le titre : sa colonne répéterait la même valeur.
  const seulChantier =
    colonnes.includes("territoire") && chantiers.size === 1
      ? lignes[0]?.chantier
      : undefined;
  const colonnesAffichees = colonnes.filter(
    (colonne) => colonne !== "chantier" || !seulChantier,
  );

  return (
    <section className="border border-dsfr-grey-925 bg-white">
      <p className="mb-0 px-4 py-3 text-sm font-bold text-dsfr-grey-50">
        {[
          titre,
          ...(seulChantier ? [libelleChantier(seulChantier)] : []),
          ...(totaux
            ? [
                pluriel(totaux.personnes, "personne", "personnes"),
                ...(totaux.territoires === undefined
                  ? []
                  : [pluriel(totaux.territoires, "territoire", "territoires")]),
              ]
            : []),
        ].join(" · ")}
      </p>
      {sansPersonne.length > 0 && (
        <p className="mb-0 border-t border-dsfr-grey-925 px-4 py-2 text-sm text-dsfr-grey-50">
          {absence} :{" "}
          {sansPersonne
            .map(
              ({ territoire, chantier }) =>
                territoire?.nom ?? (chantier ? libelleChantier(chantier) : ""),
            )
            .join(", ")}
          .
        </p>
      )}
      <Table.Root
        caption={titre}
        captionHidden
        containerClassName="max-h-[28rem] overflow-y-auto border-t border-dsfr-grey-925"
      >
        <Table.Header>
          <Table.Row>
            {colonnesAffichees.map((colonne) => (
              <Table.ColumnHeaderCell className={CELLULE} key={colonne}>
                {colonne === "territoire" ? "Territoire" : "Chantier"}
              </Table.ColumnHeaderCell>
            ))}
            <Table.ColumnHeaderCell className={CELLULE}>
              {titre}
            </Table.ColumnHeaderCell>
          </Table.Row>
        </Table.Header>
        <Table.Body>
          {lignes.map((ligne) => (
            <Table.Row
              key={`${ligne.territoire?.code ?? ""}-${ligne.chantier?.id ?? ""}`}
            >
              {colonnesAffichees.map((colonne) => (
                <Table.Cell className={CELLULE} key={colonne}>
                  {colonne === "territoire"
                    ? ligne.territoire?.nom
                    : ligne.chantier && libelleChantier(ligne.chantier)}
                </Table.Cell>
              ))}
              <Table.Cell className={CELLULE}>
                <Personnes references={ligne.personnes} />
              </Table.Cell>
            </Table.Row>
          ))}
        </Table.Body>
      </Table.Root>
    </section>
  );
};

/**
 * Les personnes d'un chantier ou d'un territoire, au-delà de ce que le modèle
 * écrit lui-même : une section par rôle, les noms résolus par l'interface.
 */
export const TableauPersonnes = ({
  output,
}: {
  output: GetPersonnesOutput;
}) => (
  // Déborde de la colonne de texte comme l'encart de synthèse, quand le fil est assez large.
  <div className="flex flex-col gap-4 @5xl:-mx-16">
    {output.lignes_total !== undefined && (
      <p className="mb-0 text-sm text-dsfr-grey-50">
        Le tableau affiche les {output.lignes.length.toLocaleString("fr-FR")}{" "}
        premières lignes sur {output.lignes_total.toLocaleString("fr-FR")}.
        Précisez un chantier ou un territoire pour obtenir la liste complète.
      </p>
    )}
    {ROLES_PERSONNES.filter((role) =>
      output.lignes.some((ligne) => ligne.role === role),
    ).map((role) => (
      <SectionRole key={role} output={output} role={role} />
    ))}
  </div>
);
