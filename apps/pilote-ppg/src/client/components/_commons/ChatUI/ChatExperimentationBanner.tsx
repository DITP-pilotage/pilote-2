import Link from "next/link";
import { useState } from "react";
import { CloseLineIcon } from "@/components/_commons/Icones/CloseLineIcon";

export const CHARTE_IA_URL =
  "https://docs.numerique.gouv.fr/docs/fa8a98a7-bb77-4c07-9a16-bd80006ee5ec/";

const LIEN = "whitespace-nowrap font-medium text-primary hover:underline";

export const ChatExperimentationBanner = ({
  compact = false,
}: {
  compact?: boolean;
}) => {
  const [isVisible, setIsVisible] = useState(true);

  if (!isVisible) return null;

  return (
    <div className="flex shrink-0 items-start gap-3 border-t border-dsfr-blue-france-850 bg-dsfr-info-950 px-4 py-1.5 text-xs leading-[18px] text-dsfr-grey-200">
      <span className="mt-px shrink-0 font-bold uppercase tracking-wide text-dsfr-flat-info">
        Expérimentation
      </span>
      {compact ? (
        <span className="flex-1">
          Vos retours orientent les corrections. Interactions pseudonymisées.{" "}
          <a
            className={LIEN}
            href={CHARTE_IA_URL}
            rel="noopener noreferrer"
            target="_blank"
          >
            Charte IA
          </a>
        </span>
      ) : (
        <span className="flex flex-1 flex-col gap-0.5">
          <span>
            Vous testez une version en construction : vos retours orientent les
            prochaines corrections. Vos interactions sont pseudonymisées et
            analysées pour améliorer l&apos;outil.
          </span>
          <span className="flex flex-wrap gap-x-4">
            <a
              className={LIEN}
              href={CHARTE_IA_URL}
              rel="noopener noreferrer"
              target="_blank"
            >
              Charte d&apos;utilisation de l&apos;IA dans PILOTE
            </a>
            <Link
              className={LIEN}
              href="/donnees-personnelles-cookies"
              target="_blank"
            >
              Données personnelles et cookies
            </Link>
          </span>
        </span>
      )}
      <button
        aria-label="Masquer le bandeau"
        className="flex h-7 w-7 shrink-0 items-center justify-center text-dsfr-mention-grey transition-colors hover:bg-white/60 hover:text-dsfr-grey-50"
        onClick={() => setIsVisible(false)}
        type="button"
      >
        <CloseLineIcon className="h-4 w-4" fill="currentColor" />
      </button>
    </div>
  );
};
