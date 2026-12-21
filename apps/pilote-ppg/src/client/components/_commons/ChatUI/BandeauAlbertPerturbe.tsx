import { api } from "@/server/framework/trpc/api";
import { Icone } from "@/components/_commons/Icone";
import { WarningIcon } from "@/components/_commons/Icones/WarningIcon";
import { useEnv } from "@/client/hooks/useEnv";

const REFRESH_INTERVAL_MS = 5 * 60 * 1000;

/**
 * Prévient que la sonde signale Albert comme perturbé (PIL-2122). Sans lecture
 * réussie, rien ne s'affiche : après un échec, `data` garde l'ancienne valeur.
 */
export const BandeauAlbertPerturbe = () => {
  const ffBandeau = useEnv("NEXT_PUBLIC_FF_BANDEAU_ALBERT_PERTURBE");
  const { data: isPerturbe, isSuccess } = api.albert.isPerturbe.useQuery(
    undefined,
    { enabled: ffBandeau, refetchInterval: REFRESH_INTERVAL_MS },
  );

  if (!ffBandeau || !isSuccess || !isPerturbe) return null;

  return (
    <div
      className="flex shrink-0 items-center gap-1.5 border-b border-dsfr-grey-925 bg-dsfr-warning-950 px-4 py-2 text-xs leading-[18px] text-dsfr-warning-425"
      role="status"
    >
      <Icone
        className="h-3.5 w-3.5 shrink-0 text-current"
        icone={WarningIcon}
      />
      <span>
        Albert est perturbé en ce moment. Les réponses peuvent être lentes ou
        échouer.
      </span>
    </div>
  );
};
