import { EditeurRiche } from '@/components/editeur-riche/EditeurRiche'
import { Text } from '@pilote/kpilote-ui/Typography'

// Le champ de texte riche des modales d'écriture. L'aide vit sous le champ : le pied
// de la modale ne garde que les boutons.
export function ChampContenuRiche({
  label,
  aide,
  contenu,
  onChange,
}: {
  label: string
  aide?: string | undefined
  contenu: string
  onChange: (contenu: string) => void
}) {
  return (
    <div>
      <Text variant="caption" weight="semibold" tone="muted" className="mb-2 block">
        {label}
      </Text>
      <EditeurRiche contenu={contenu} onChange={onChange} />
      {aide ? (
        <Text variant="caption" tone="muted" className="mt-2 block">
          {aide}
        </Text>
      ) : null}
    </div>
  )
}
