import { Icone } from "@/components/_commons/Icone";
import { ArrowSLine1Icon } from "@/components/_commons/Icones/ArrowSLine1Icon";
import { UserLineIcon } from "@/components/_commons/Icones/UserLineIcon";

type BoutonIdentifiantsPiloteProps = {
  onClick: () => void;
};

/**
 * Connexion par le parcours Keycloak historique (adresse électronique et mot
 * de passe), proposée en second sous le bouton ProConnect.
 */
export const BoutonIdentifiantsPilote = ({
  onClick,
}: BoutonIdentifiantsPiloteProps) => (
  <button
    className="flex w-full items-center gap-4 border border-primary bg-white px-4 py-3 text-left hover:bg-dsfr-alt-blue-france focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-dsfr-focus"
    onClick={onClick}
    type="button"
  >
    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-dsfr-alt-blue-france">
      <Icone className="h-5 w-5 text-primary" icone={UserLineIcon} />
    </span>
    <span className="flex flex-1 flex-col">
      <span className="font-medium text-primary">
        Se connecter avec mes identifiants PILOTE
      </span>
      <span className="text-xs text-dsfr-mention-grey">
        Adresse électronique et mot de passe
      </span>
    </span>
    <span aria-hidden="true" className="flex shrink-0">
      <Icone className="h-5 w-5 text-primary" icone={ArrowSLine1Icon} />
    </span>
  </button>
);
