import { useState } from "react";
import { api } from "@/server/framework/trpc/api";
import { Button } from "@/components/shared/Button";
import { ModaleNouvelleReference } from "@/components/PagePanelAdministrateur/Albert/ModaleNouvelleReference";
import { sondeStatusText } from "@/components/PagePanelAdministrateur/Albert/sondeStatusText";

/** L'état de la sonde qui mesure Albert toutes les 30 minutes (PIL-2122). */
export const AlbertSondeStatus = () => {
  const [isResetting, setIsResetting] = useState(false);
  const { data: sondeStatus, dataUpdatedAt } =
    api.albert.sonde.status.useQuery();

  if (!sondeStatus) return null;

  const { state, reference } = sondeStatusText({
    sondeStatus,
    now: new Date(dataUpdatedAt),
  });

  return (
    <section className="mb-8">
      <h2 className="text-xl font-bold text-dsfr-grey-50 mb-1">Sonde</h2>
      <p className="text-sm mb-1">{state}</p>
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
