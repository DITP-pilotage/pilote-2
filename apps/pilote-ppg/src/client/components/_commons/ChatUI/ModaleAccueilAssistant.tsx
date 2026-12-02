import { useState } from "react";
import { Button } from "@/components/shared/Button";
import { Modale } from "@/components/shared/Modale";
import { CHARTE_IA_URL } from "@/components/_commons/ChatUI/ChatExperimentationBanner";
import { NOM_ASSISTANT } from "@/components/_commons/ChatUI/libellesAssistant";
import { api } from "@/server/framework/trpc/api";

const ENGAGEMENTS = [
  "Utilisez-le librement, au fil de vos besoins",
  "Évaluez chaque réponse avec les boutons Utile / Pas utile",
  "Décrivez ce qui n'a pas fonctionné quand une réponse est inexacte ou incomplète",
  "L'équipe analyse vos retours et publie les corrections",
];

// Les conditions de l'expérimentation, présentées une seule fois par compte :
// la date d'acceptation est enregistrée en base. Fermée sans accepter, la modale
// revient au prochain chargement de page.
export const ModaleAccueilAssistant = () => {
  const [fermee, setFermee] = useState(false);
  const utils = api.useUtils();
  const { data: acceptation } = api.albertAccess.monAcceptation.useQuery(
    undefined,
    { staleTime: Infinity },
  );
  const accepter = api.albertAccess.accepter.useMutation({
    onSuccess: (resultat) => {
      utils.albertAccess.monAcceptation.setData(undefined, resultat);
    },
  });

  if (!acceptation || acceptation.dateAcceptation !== null || fermee) {
    return null;
  }

  return (
    <Modale
      onOpenChange={(ouvert) => {
        if (!ouvert) setFermee(true);
      }}
      open
      size="sm"
      title={
        <>
          <span className="mb-3 block w-fit bg-dsfr-info-950 px-2 py-0.5 text-xs font-bold uppercase tracking-wide text-dsfr-flat-info">
            Expérimentation
          </span>
          Vous testez, vous décidez
        </>
      }
    >
      <p className="text-sm leading-6 text-dsfr-grey-200">
        L&apos;{NOM_ASSISTANT} est une expérimentation de la DITP, en
        construction. Certaines réponses seront utiles, d&apos;autres moins,
        d&apos;autres ne pourront pas aboutir. Dites-le nous : vos retours
        décident de nos prochaines évolutions.
      </p>
      <ol className="flex list-decimal flex-col gap-1.5 pl-5 text-sm leading-6 text-dsfr-grey-50">
        {ENGAGEMENTS.map((engagement) => (
          <li className="pb-0" key={engagement}>
            {engagement}
          </li>
        ))}
      </ol>
      <div className="mt-6 flex flex-col gap-4 border-t border-dsfr-grey-900 pt-4 md:flex-row md:items-end md:justify-between">
        <p className="mb-0 text-xs leading-5 text-dsfr-mention-grey">
          <a
            className="font-medium text-primary hover:underline"
            href={CHARTE_IA_URL}
            rel="noopener noreferrer"
            target="_blank"
          >
            Charte d&apos;utilisation de l&apos;IA dans PILOTE
          </a>
          <br />
          Vos interactions sont pseudonymisées.
        </p>
        <Button
          disabled={accepter.isPending}
          onClick={() => accepter.mutate()}
          variant="primary"
        >
          Je participe
        </Button>
      </div>
    </Modale>
  );
};
