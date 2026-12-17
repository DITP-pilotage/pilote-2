import { clsxm } from './clsxm'

// Un nombre pas encore connu : une barre à la hauteur du texte et, par défaut, à la
// largeur d'un nombre court (`className` l'élargit à tout un compte avec son libellé),
// dans la couleur du texte qui l'entoure. Comme les squelettes de bloc, elle
// n'apparaît qu'au-delà de 400 ms, mais garde sa place dès le départ.
export function NumberSkeleton({ className }: { className?: string }) {
  return (
    <span aria-hidden className="inline-flex max-w-full animate-delayed-fade-in">
      <span
        className={clsxm(
          'inline-block h-[0.8em] w-[2ch] max-w-full animate-pulse rounded-sm bg-current/20 motion-reduce:animate-none',
          className,
        )}
      />
    </span>
  )
}
