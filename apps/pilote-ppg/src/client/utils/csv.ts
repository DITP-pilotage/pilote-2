export const filtrerLesTerritoires = <
  T extends { estApplicable: boolean | null; territoireCode: string },
>(
  donnees: T[],
  territoiresPourExport: string[],
): T[] =>
  donnees.filter(
    (t) =>
      t.estApplicable !== false &&
      territoiresPourExport.includes(t.territoireCode),
  );

// Un tableur \u00E9value comme une formule une cellule qui commence par l'un de ces caract\u00E8res.
const DEBUT_DE_FORMULE = /^[=+\-@\t\r]/;

const estUnNombre = (cellule: string) =>
  /^[+-]?\d+([.,]\d+)?(e[+-]?\d+)?%?$/i.test(cellule.replace(/\s/g, ""));

/** Le texte libre (un motif, par exemple) ne doit pas s'ex\u00E9cuter \u00E0 l'ouverture du fichier ; un nombre n\u00E9gatif reste un nombre. */
const neutraliserFormule = (cellule: string) =>
  DEBUT_DE_FORMULE.test(cellule) && !estUnNombre(cellule)
    ? `'${cellule}`
    : cellule;

export const genererContenuCsv = (lignes: string[][]): string => {
  const bom = "\uFEFF";
  const corps = lignes
    .map((ligne) =>
      ligne
        .map(
          (cellule) => `"${neutraliserFormule(cellule).replace(/"/g, '""')}"`,
        )
        .join(";"),
    )
    .join("\n");
  return bom + corps;
};

export const telechargerCsv = (contenu: string, nomFichier: string): void => {
  const blob = new Blob([contenu], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const lien = document.createElement("a");
  lien.href = url;
  lien.download = `${nomFichier}.csv`;
  document.body.appendChild(lien);
  lien.click();
  document.body.removeChild(lien);
  URL.revokeObjectURL(url);
};
