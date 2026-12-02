import { CategorieConfiancePill } from '@/components/indicateurs/CategorieConfiancePill'
import { useSelectIndividu } from '@/components/indicateurs/useSelectIndividu'
import { type IndividuCategorie } from '@/components/widgets/carteConfiance'
import { Table } from '@pilote/kpilote-ui/Table'
import { clsxm } from '@pilote/kpilote-ui/clsxm'

// Sans valeur ni date : le tableau sert à repérer les individus à suivre.
// Hauteur bornée sur celle de la carte voisine, la liste défile dans le bloc.
export function ConfianceIndividusTable({
  referentielId,
  individuId,
  individusCategories,
}: {
  referentielId: string
  /** Individu sélectionné sur la fiche, mis en évidence. */
  individuId: string
  individusCategories: ReadonlyArray<IndividuCategorie>
}) {
  const selectIndividu = useSelectIndividu({ referentielId, source: 'list' })

  return (
    <div className="max-h-[560px] overflow-y-auto rounded-xl border border-border">
      <table className="w-full text-sm">
        <Table.Head>
          <tr>
            <Table.HeaderCell className="sticky top-0 bg-surface-tinted">Individu</Table.HeaderCell>
            <Table.HeaderCell className="sticky top-0 bg-surface-tinted">
              Niveau de confiance
            </Table.HeaderCell>
          </tr>
        </Table.Head>
        <Table.Body>
          {individusCategories.map(({ individu, categorie }) => {
            const selectionne = individu.id === individuId
            return (
              <Table.Row
                key={individu.id}
                aria-current={selectionne ? 'true' : undefined}
                className={clsxm(selectionne && 'bg-primary-tinted')}
              >
                <Table.Cell>
                  <button
                    type="button"
                    onClick={() => selectIndividu(individu.id)}
                    className="text-left font-medium text-primary hover:underline"
                  >
                    {individu.nom}
                  </button>
                </Table.Cell>
                <Table.Cell>
                  <CategorieConfiancePill categorie={categorie} />
                </Table.Cell>
              </Table.Row>
            )
          })}
        </Table.Body>
      </table>
    </div>
  )
}
