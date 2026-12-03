import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Button } from "@/components/shared/Button";
import { Modale } from "@/components/shared/Modale";
import { useAlbertConversation } from "@/components/_commons/ChatUI/AlbertConversationProvider";
import { CHARTE_IA_URL } from "@/components/_commons/ChatUI/ChatExperimentationBanner";
import { NOM_ASSISTANT } from "@/components/_commons/ChatUI/libellesAssistant";
import { api } from "@/server/framework/trpc/api";

const ENGAGEMENTS = [
  "Utilisez-le librement, au fil de vos besoins",
  "Évaluez chaque réponse avec les boutons Utile / Pas utile",
  "Décrivez ce qui n'a pas fonctionné quand une réponse est inexacte ou incomplète",
  "L'équipe analyse vos retours et publie les corrections",
];

// Le bouton ne s'active qu'après ce délai, pour inviter à lire avant d'accepter.
export const DELAI_ACTIVATION_PARTICIPATION_MS = 2500;

// Les conditions de l'expérimentation, présentées une seule fois par compte :
// la date d'acceptation est enregistrée en base. Sans acceptation, pas
// d'assistant : fermer la modale (bouton, overlay, Échap) masque l'assistant,
// et elle revient à sa prochaine ouverture.
export const ModaleAccueilAssistant = () => {
  const { minimize } = useAlbertConversation();
  const utils = api.useUtils();
  const { data: experimentation } = api.albertAccess.experimentation.useQuery(
    undefined,
    {
      staleTime: Infinity,
    },
  );
  const accepter = api.albertAccess.accepter.useMutation({
    onSuccess: (resultat) => {
      utils.albertAccess.experimentation.setData(undefined, (precedente) =>
        precedente
          ? { ...precedente, dateAcceptation: resultat.dateAcceptation }
          : precedente,
      );
    },
  });

  if (!experimentation || experimentation.dateAcceptation !== null) {
    return null;
  }

  return (
    <Modale
      onOpenChange={(ouvert) => {
        if (!ouvert) minimize();
      }}
      open
      size="sm"
      title={
        <>
          <span className="mb-3 block w-fit bg-dsfr-info-950 px-2 py-0.5 text-xs font-bold uppercase tracking-wide text-dsfr-flat-info">
            Expérimentation
          </span>
          Bienvenue dans l&apos;expérimentation de l&apos;assistant IA de PILOTE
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
        <BoutonJeParticipe
          enCours={accepter.isPending}
          onParticiper={() => accepter.mutate()}
        />
      </div>
    </Modale>
  );
};

// Monté avec la modale : le délai repart à chaque ouverture. Pendant le
// décompte, un liseré se remplit de gauche à droite en bas du bouton.
export const BoutonJeParticipe = ({
  enCours,
  onParticiper,
}: {
  enCours: boolean;
  onParticiper: () => void;
}) => {
  const [actif, setActif] = useState(false);
  const remplissage = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const minuteur = setTimeout(
      () => setActif(true),
      DELAI_ACTIVATION_PARTICIPATION_MS,
    );
    return () => clearTimeout(minuteur);
  }, []);

  // Lancée avant le premier affichage : le liseré part vide, sans image pleine
  // furtive. Une animation Web part de sa première étape même dans le portail
  // de la modale, là où une transition CSS s'affichait directement remplie.
  useLayoutEffect(() => {
    const animation = remplissage.current?.animate?.(
      [{ transform: "scaleX(0)" }, { transform: "scaleX(1)" }],
      {
        duration: DELAI_ACTIVATION_PARTICIPATION_MS,
        easing: "linear",
        fill: "forwards",
      },
    );
    return () => animation?.cancel();
  }, []);

  return (
    <Button
      className="relative shrink-0 overflow-hidden"
      disabled={!actif || enCours}
      onClick={onParticiper}
      variant="primary"
    >
      {actif ? null : (
        <span
          aria-hidden="true"
          className="absolute inset-x-0 bottom-0 h-[3px] origin-left bg-primary motion-reduce:hidden"
          ref={remplissage}
        />
      )}
      <span className="relative">Je participe</span>
    </Button>
  );
};
