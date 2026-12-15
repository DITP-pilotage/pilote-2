import { TriangleAlert } from 'lucide-react'

// Une erreur de widget (droits, donnée absente) reste dans son cadre : le reste s'affiche.
export function WidgetError() {
  return (
    <div className="flex h-full items-center gap-2 rounded-lg border border-error p-4 text-sm text-text">
      <TriangleAlert className="size-4 text-error" />
      Ce widget n&apos;a pas pu être affiché.
    </div>
  )
}
