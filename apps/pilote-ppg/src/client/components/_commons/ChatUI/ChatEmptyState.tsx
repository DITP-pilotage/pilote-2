import { useEffect, useRef, useState, type ComponentType } from "react";
import { AlbertMonogramme } from "@/components/_commons/ChatUI/AlbertMonogramme";
import { IconeDepliage } from "@/components/_commons/ChatUI/IconeDepliage";
import { NOM_ASSISTANT } from "@/components/_commons/ChatUI/libellesAssistant";
import { useChatContext } from "@/components/_commons/ChatUI/ChatContext";
import { Icone } from "@/components/_commons/Icone";
import {
  propositionMode,
  propositionsShownEvent,
} from "@/components/_commons/ChatUI/assistantEvents";

export type ChatScenario = {
  id: string;
  label: string;
  message: string;
  mode: "send" | "fill";
  icone?: ComponentType<{ className: string; fill: string }>;
};

export type ChatScenarioGroup = {
  label: string;
  scenarios: ChatScenario[];
};

export type ChatScenarios =
  | { kind: "flat"; scenarios: ChatScenario[] }
  | { kind: "grouped"; groups: ChatScenarioGroup[] };

export type ContexteAccueil = {
  territoireNom: string;
  jalon: number;
  chantierId?: string;
};

export const ChatEmptyState = ({
  scenarios,
  contexte,
}: {
  scenarios?: ChatScenarios;
  contexte?: ContexteAccueil;
}) => {
  const { sendMessage, fillInput, track } = useChatContext();
  const trackRef = useRef(track);

  useEffect(() => {
    trackRef.current = track;
  }, [track]);

  // Les propositions changent avec la page tant que la conversation est vide.
  useEffect(() => {
    if (scenarios) trackRef.current(propositionsShownEvent(scenarios));
  }, [scenarios]);

  const handleClick = (scenario: ChatScenario) => {
    const proposition = {
      id: scenario.id,
      mode: propositionMode(scenario.mode),
    };
    track({
      action: "select",
      name: "prompt_proposition.click",
      dimensions: {
        proposition_id: proposition.id,
        proposition_mode: proposition.mode,
      },
    });
    if (scenario.mode === "send") {
      sendMessage({ text: scenario.message, proposition });
    } else {
      fillInput(scenario.message, proposition);
    }
  };

  const renderScenarioGrid = (scenarioList: ChatScenario[]) => (
    <div className="grid grid-cols-1 gap-2.5 @lg:grid-cols-2">
      {scenarioList.map((scenario) => (
        <button
          className="flex min-h-[76px] flex-col items-start gap-2 border border-dsfr-grey-900 bg-white p-3.5 text-left text-sm font-medium leading-5 text-dsfr-grey-50 transition-colors hover:border-primary hover:bg-dsfr-alt-blue-france hover:text-primary"
          key={scenario.id}
          onClick={() => handleClick(scenario)}
          type="button"
        >
          {scenario.icone && (
            <Icone className="h-4 w-4 text-primary" icone={scenario.icone} />
          )}
          {scenario.label}
        </button>
      ))}
    </div>
  );

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col justify-center gap-7 py-8">
      <div className="flex flex-col gap-3">
        <AlbertMonogramme taille="lg" />
        <h2 className="text-xl font-bold leading-7 text-dsfr-grey-50 mb-0 @lg:text-[26px] @lg:leading-8">
          Bonjour, je suis l&apos;{NOM_ASSISTANT}.
        </h2>
        <p className="text-[15px] leading-6 text-dsfr-mention-grey mb-0">
          {contexte ? (
            <>
              Je synthétise les données PILOTE{" "}
              {contexte.chantierId ? (
                <>
                  du chantier{" "}
                  <strong className="text-dsfr-grey-50">
                    {contexte.chantierId}
                  </strong>{" "}
                  sur{" "}
                </>
              ) : (
                "de "
              )}
              <strong className="text-dsfr-grey-50">
                {contexte.territoireNom}
              </strong>{" "}
              au jalon {contexte.jalon} : chantiers, indicateurs, commentaires.
            </>
          ) : (
            <>
              Je synthétise les données PILOTE : chantiers, indicateurs,
              commentaires.
            </>
          )}{" "}
          {scenarios
            ? "Choisissez un point de départ ou posez votre question."
            : "Posez votre question."}
        </p>
        <RecommandationsUtilisation />
      </div>
      {!scenarios ? null : scenarios.kind === "flat" ? (
        renderScenarioGrid(scenarios.scenarios)
      ) : (
        <div className="flex flex-col gap-6">
          {scenarios.groups
            .filter((group) => group.scenarios.length > 0)
            .map((group) => (
              <div className="flex flex-col gap-2.5" key={group.label}>
                <p className="text-[11px] font-bold uppercase tracking-wide text-dsfr-mention-grey mb-0">
                  {group.label}
                </p>
                {renderScenarioGrid(group.scenarios)}
              </div>
            ))}
        </div>
      )}
    </div>
  );
};

// Une recommandation qui n'a plus lieu d'être sort de la liste : elle décrit
// l'assistant tel qu'il est aujourd'hui, pas une limite définitive.
const RECOMMANDATIONS_UTILISATION = [
  {
    titre: "Périmètre géographique",
    texte:
      "les analyses portant simultanément sur l'ensemble des départements français peuvent être plus approximatives. Privilégiez la maille régionale pour une analyse nationale et les départements d'une même région pour une analyse départementale.",
  },
  {
    titre: "Nombre de chantiers",
    texte:
      "privilégiez les demandes portant sur un nombre restreint de chantiers à la fois.",
  },
  {
    titre: "Vocabulaire métier",
    texte:
      "certains termes propres au pilotage de vos actions peuvent être mal interprétés par l'assistant. N'hésitez pas à signaler ces incompréhensions via la fonctionnalité de retour utilisateur ou auprès de l'équipe support.",
  },
];

const RecommandationsUtilisation = () => {
  const [ouvert, setOuvert] = useState(true);

  return (
    <details
      className="mt-1 border border-dsfr-blue-france-925 bg-dsfr-alt-blue-france"
      onToggle={(event) => setOuvert(event.currentTarget.open)}
      open={ouvert}
    >
      <summary className="flex cursor-pointer list-none items-center gap-1.5 px-4 py-3 text-[13px] font-bold leading-5 text-primary [&::-webkit-details-marker]:hidden">
        <IconeDepliage deplie={ouvert} />
        Quelques recommandations d&apos;utilisation
      </summary>
      <p className="-mt-1.5 mb-1 pl-[38px] pr-4 text-[13px] leading-5 text-dsfr-grey-50">
        Pour obtenir des réponses plus fiables, nous vous recommandons les
        usages suivants :
      </p>
      <ul className="mb-0 flex list-disc flex-col gap-1 pb-3 pl-[42px] pr-4 text-[13px] leading-5 text-dsfr-grey-50">
        {RECOMMANDATIONS_UTILISATION.map((recommandation) => (
          <li className="pb-0" key={recommandation.titre}>
            <strong>{recommandation.titre}</strong> : {recommandation.texte}
          </li>
        ))}
      </ul>
    </details>
  );
};
