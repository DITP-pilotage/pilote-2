import { Link } from '@tanstack/react-router'

import { Marianne } from '@pilote/kpilote-ui/Marianne'

const LEGAL_LINK_CLASS_NAME = 'transition-colors hover:text-primary'

export function AppFooter() {
  return (
    <footer className="border-t-2 border-primary bg-surface">
      <div className="mx-auto max-w-7xl px-6 pb-6 pt-8 sm:px-8">
        <div className="flex flex-col gap-8 pb-8 sm:flex-row sm:items-start sm:justify-between sm:gap-12">
          <Marianne className="shrink-0" />
          <p className="max-w-2xl text-sm leading-relaxed text-text-muted">
            KPILOTE est le produit numérique de l’État pour suivre et piloter vos indicateurs. Il
            est développé et mis à disposition par la Direction interministérielle de la
            transformation publique.
          </p>
        </div>

        <ul className="flex flex-wrap gap-x-6 gap-y-2 border-t border-border pt-4 text-xs text-text-subtle">
          <li>
            <Link to="/accessibilite" className={LEGAL_LINK_CLASS_NAME}>
              Accessibilité : non conforme
            </Link>
          </li>
          <li>
            <Link to="/mentions-legales" className={LEGAL_LINK_CLASS_NAME}>
              Mentions légales
            </Link>
          </li>
          <li>
            <Link to="/donnees-personnelles" className={LEGAL_LINK_CLASS_NAME}>
              Données personnelles et cookies
            </Link>
          </li>
          <li>
            <Link
              to="/centre-aide"
              search={{ article: undefined }}
              className={LEGAL_LINK_CLASS_NAME}
            >
              Centre d’aide
            </Link>
          </li>
        </ul>
      </div>
    </footer>
  )
}
