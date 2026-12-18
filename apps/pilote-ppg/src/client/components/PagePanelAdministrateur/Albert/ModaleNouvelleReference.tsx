import { toast } from "sonner";
import { api } from "@/server/framework/trpc/api";
import { Button } from "@/components/shared/Button";
import { Modale } from "@/components/shared/Modale";
import { MIN_REFERENCE_DAYS } from "@/shared/albert/referenceSonde";

const TOAST_OPTIONS = {
  duration: 3000,
  position: "top-right",
  richColors: true,
} as const;

export const ModaleNouvelleReference = ({
  onClose,
}: {
  onClose: () => void;
}) => {
  const utils = api.useUtils();
  const resetReference = api.albert.sonde.resetReference.useMutation({
    onSuccess: async () => {
      await utils.albert.sonde.status.invalidate();
      toast.success("Nouvelle référence en construction.", TOAST_OPTIONS);
      onClose();
    },
    onError: (error) => toast.error(error.message, TOAST_OPTIONS),
  });

  return (
    <Modale
      onOpenChange={(ouverte) => {
        if (!ouverte) onClose();
      }}
      open
      size="sm"
      title="Repartir d'une nouvelle référence"
    >
      <p>
        Les mesures déjà prises ne compteront plus. Pendant au moins{" "}
        {MIN_REFERENCE_DAYS} jours ouvrés, seules les pannes seront détectées.
        Si Albert est signalé comme perturbé à cause d&apos;une lenteur, le
        bandeau disparaîtra dans l&apos;heure.
      </p>
      <div className="mt-6 flex justify-end gap-4">
        <Button onClick={onClose} variant="secondary">
          Annuler
        </Button>
        <Button
          onClick={() => {
            if (resetReference.isPending) return;
            resetReference.mutate();
          }}
          variant="primary"
        >
          Repartir de zéro
        </Button>
      </div>
    </Modale>
  );
};
