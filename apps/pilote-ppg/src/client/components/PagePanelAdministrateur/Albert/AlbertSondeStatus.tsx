import { useState } from "react";
import { $Enums } from "@prisma/client";
import { api } from "@/server/framework/trpc/api";
import { Button } from "@/components/shared/Button";
import { Notice } from "@/components/shared/Notice";
import { ModaleNouvelleReference } from "@/components/PagePanelAdministrateur/Albert/ModaleNouvelleReference";
import { sondeStatusText } from "@/components/PagePanelAdministrateur/Albert/sondeStatusText";

/** L'état de la sonde qui mesure Albert toutes les 30 minutes (PIL-2122). */
export const AlbertSondeStatus = () => {
  const [isResetting, setIsResetting] = useState(false);
  const { data: sondeStatus, dataUpdatedAt } =
    api.albert.sonde.status.useQuery();

  if (!sondeStatus) return null;

  const { state, latest, reference } = sondeStatusText({
    sondeStatus,
    now: new Date(dataUpdatedAt),
  });

  return (
    <section className="mb-8">
      <h2 className="text-xl font-bold text-dsfr-grey-50 mb-1">Sonde</h2>
      {sondeStatus.status === $Enums.sonde_albert_status.PERTURBE ? (
        <Notice
          className="my-2"
          containerClassName="px-4"
          title={state}
          variant="warning"
        >
          {latest}
        </Notice>
      ) : (
        <p className="text-sm mb-1">
          {state} {latest}
        </p>
      )}
      <p className="text-sm text-dsfr-mention-grey mb-4">{reference}</p>
      <Button
        onClick={() => setIsResetting(true)}
        size="sm"
        variant="secondary"
      >
        Repartir d&apos;une nouvelle référence
      </Button>
      {isResetting && (
        <ModaleNouvelleReference onClose={() => setIsResetting(false)} />
      )}
    </section>
  );
};
