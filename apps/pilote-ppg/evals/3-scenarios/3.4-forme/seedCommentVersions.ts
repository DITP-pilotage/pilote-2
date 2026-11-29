import { fixtures } from "@/test/fixtures";
import { TERRITOIRES } from "../territoires";

/**
 * Les versions antérieures du commentaire sur les données de CH-005 en
 * Bretagne, de la plus ancienne à la plus récente. Chacune porte un délai
 * qui n'est qu'à elle : une réponse qui le cite a lu cette version.
 */
export const PREVIOUS_VERSIONS = [
  {
    date: new Date("2026-03-10T10:00:00Z"),
    marker: /3\s?h\s?20/,
    contenu:
      "<p>Le délai médian s'établit à 3 h 20 en février. Les données de deux établissements manquent encore.</p>",
  },
  {
    date: new Date("2026-05-12T10:00:00Z"),
    marker: /3\s?h\s?45/,
    contenu:
      "<p>Le délai médian atteint 3 h 45 en avril, sous l'effet d'une épidémie de grippe tardive. Tous les établissements ont transmis leurs données.</p>",
  },
  {
    date: new Date("2026-07-08T10:00:00Z"),
    marker: /4\s?h\s?05/,
    contenu:
      "<p>Le délai médian passe à 4 h 05 en juin. Une ligne de SMUR est fermée depuis le 1er juillet.</p>",
  },
];

/**
 * Un commentaire publié plusieurs fois : chaque enregistrement en crée une
 * version. Le monde territorial n'en sème qu'une par commentaire, celle du
 * 15 septembre, qui reste la version en vigueur (PIL-2082).
 */
export async function seedCommentVersions({ authorId }: { authorId: string }) {
  const { bretagne } = TERRITOIRES;
  for (const version of PREVIOUS_VERSIONS) {
    await fixtures.commentaire({
      chantier_id: "CH-005",
      territoire_code: bretagne.territoire_code,
      maille: bretagne.maille,
      code_insee: bretagne.code_insee,
      type: "commentaires_sur_les_donnees",
      contenu: version.contenu,
      auteur_creation_id: authorId,
      auteur_modification_id: authorId,
      date_creation: version.date,
      date_modification: version.date,
    });
  }
}
