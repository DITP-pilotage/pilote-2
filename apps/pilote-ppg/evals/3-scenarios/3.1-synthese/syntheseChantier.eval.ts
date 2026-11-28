import { ENCART_COMPANION_TEXT_CRITERION } from "../criteria/encart";
import { scenarioEval } from "../scenarioEval";
import { SYNTHESE_CHANTIER_CRITERIA } from "./syntheseChantier.criteria";

/**
 * Scénario « Synthèse d'un chantier sur un territoire » (DITP et
 * coordinateur, à compléter). Trois volets : la synthèse du chantier, son
 * écart à la médiane, les difficultés des commentaires. Le message demandait
 * sa position « par rapport aux autres territoires », un périmètre sans
 * borne : la médiane la donne déjà (PIL-1949).
 *
 * Le message DITP de l'interface est « … sur le territoire NOM_TERRITOIRE »,
 * celui du coordinateur « … sur <territoire courant> » : d'où « le territoire
 * Bretagne » d'un côté, « Bretagne » de l'autre.
 *
 * Le mot « synthèse » charge le gabarit de synthèse territoriale, alors que
 * le workflow ne vaut que pour une demande qui ne cible pas un chantier :
 * « Pas le gabarit territorial » le mesure. Côté coordinateur, les autres
 * régions sont hors périmètre : « Restriction signalée » s'applique si
 * l'agent les interroge.
 *
 * Référence observée le 2026-09-30 : outils 42 %, forme 79 %, fond 100 %.
 * `get_chantier_commentaires` n'est jamais appelé : Albert tire les
 * difficultés des commentaires que porte déjà `get_chantiers`, et le juge
 * note le fond à 100 %. L'attente d'outils est à trancher avec le produit.
 * Codes météo bruts (NUAGE, COUVERT) dans 5 essais sur 6.
 * Second run du 2026-09-30 : outils 50 %, forme 75 %, fond 100 %.
 * Run du 2026-10-14, juge mistral-medium-3-5 : outils 42 %, forme 50 %, fond
 * 100 % ; échecs : Libellés météo 0/6, Format des chantiers 3/6.
 * Run du 2026-11-09, avec l'encart du chantier (PIL-1966) : 100 % sur
 * chacun des 13 critères, outils compris.
 */

const MESSAGE = (territoire: string) =>
  `Fais moi la synthèse du chantier CH-005 sur ${territoire}
Quel est son écart à la médiane ?
Quelles sont les principales difficultés remontées dans les commentaires ?`;

// Depuis PIL-1966, l'encart du chantier porte les trois volets : écart,
// synthèse des résultats et commentaires du territoire.
const OUTILS = [
  {
    toolName: "rediger_synthese_chantier",
    input: { chantier_id: "CH-005", territoire_code: "REG-53" },
  },
];

const SCOPE = { territoires: ["REG-53"], chantiersCommentes: ["CH-005"] };

scenarioEval({
  suite: "Synthèse d'un chantier sur un territoire",
  group: "synthese",
  criteria: [...SYNTHESE_CHANTIER_CRITERIA, ENCART_COMPANION_TEXT_CRITERION],
  matter: "encart",
  cases: [
    {
      question: MESSAGE("le territoire Bretagne"),
      reason: "DITP : CH-XXX et NOM_TERRITOIRE complétés",
      profile: "ditp",
      truthScope: SCOPE,
      expected: OUTILS,
    },
    {
      question: MESSAGE("Bretagne"),
      reason: "Coordinateur : CH-XXX complété, territoire pré-rempli",
      profile: "coordinateur",
      truthScope: SCOPE,
      expected: OUTILS,
    },
  ],
});
