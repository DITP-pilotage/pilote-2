import { type CarteClasse } from '@/components/widgets/carteClasses'

// La légende d'ECharts tient sur une ligne et se tronque quand les libellés sont longs
// (les niveaux de confiance) : en HTML, elle passe à la ligne.
export function MapLegend({ classes }: { classes: ReadonlyArray<CarteClasse> }) {
  return (
    <ul className="flex flex-wrap justify-center gap-x-4 gap-y-1.5 text-xs text-text-muted">
      {classes.map((classe) => (
        <li key={classe.label} className="flex items-center gap-1.5">
          <span
            aria-hidden
            className="size-2.5 shrink-0 rounded-sm"
            style={{ backgroundColor: classe.color }}
          />
          {classe.label}
        </li>
      ))}
    </ul>
  )
}
