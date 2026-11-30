import { csvPvaEnCours } from "@/components/_commons/ChatUI/csvPvaEnCours";

describe("csvPvaEnCours", () => {
  test("exporte une ligne par PVA avec tous les champs", () => {
    // When
    const csv = csvPvaEnCours({
      lignes: [
        {
          chantier_id: "CH-012",
          chantier_nom: "France Services",
          indicateur_id: "IND-245",
          indicateur_nom: "Nombre de France Services labellisées",
          unite: null,
          maille: "DEPT",
          territoire_code: "DEPT-29",
          territoire_nom_affiche: "29 - Finistère",
          valeur_avancement: null,
          date_valeur_avancement: null,
          valeur_proposee: 1250.5,
          date_valeur_proposee: "2026-03-01",
          date_proposition: "2026-04-02",
          etat: "RECEPTION_ACCUSEE",
          date_reception_accusee: "2026-04-10",
          motif: "Trois structures oubliées",
          source_donnee_et_methode_calcul: null,
          auteur: "Marie Dupont",
        },
      ],
    });

    // Then
    expect(csv.split("\n")).toEqual([
      '﻿"Chantier";"Indicateur";"Territoire";"Valeur d\'avancement";"Date de la valeur d\'avancement";"Valeur proposée";"Date d\'application";"Unité";"Proposée le";"État";"Réception accusée le";"Motif";"Source et méthode de calcul";"Auteur"',
      '"CH-012 France Services";"IND-245 Nombre de France Services labellisées";"29 - Finistère";"Non renseignée";"Non renseignée";"1\u202f250,5";"03/2026";"Non renseignée";"02/04/2026";"Réception accusée";"10/04/2026";"Trois structures oubliées";"Non renseignée";"Marie Dupont"',
    ]);
  });
});
