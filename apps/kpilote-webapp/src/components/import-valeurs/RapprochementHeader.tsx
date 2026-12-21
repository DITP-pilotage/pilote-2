// Ce que la correction remplace : un libellé, ou les cellules vides de la colonne.
export function RapprochementHeader({ libelle }: { libelle: string }) {
  if (libelle === '') {
    return (
      <>
        Cellule vide dans le fichier. Le choix s’applique à toutes les cellules vides de cette
        colonne.
      </>
    )
  }
  return (
    <>
      « {libelle} » dans le fichier. Le choix s’applique à toutes les lignes qui portent ce libellé.
    </>
  )
}
