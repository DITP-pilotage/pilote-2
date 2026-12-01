import { memo, useRef, type ReactNode } from "react";
import { toast } from "sonner";
import { PiloteUIMessage } from "@/server/albert/PiloteUIMessage";
import { AssistantMessageText } from "@/components/_commons/ChatUI/AssistantMessageText";
import { ChoicesInline } from "@/components/_commons/ChatUI/ChoicesInline";
import {
  CentreAideEncart,
  derniereConsultationCentreAide,
} from "@/components/_commons/ChatUI/CentreAideEncart";
import {
  copyDashboardImage,
  copyText,
} from "@/components/_commons/ChatUI/copyResponse";
import { DashboardRender } from "@/components/_commons/ChatUI/DashboardRender";
import { DashboardLoader } from "@/components/_commons/ChatUI/DashboardWidgets/DashboardLoader";
import type { EtatAssistant } from "@/components/_commons/ChatUI/deriverEtatAssistant";
import { SignatureAssistant } from "@/components/_commons/ChatUI/SignatureAssistant";
import {
  estSourcePart,
  SourcesConsultees,
} from "@/components/_commons/ChatUI/SourcesConsultees";
import { texteCopieCentreAide } from "@/components/_commons/ChatUI/texteCopieCentreAide";
import { SkeletonText } from "@/components/shared/Skeleton";
import { extractMessageText } from "@/components/_commons/ChatUI/utils";
import { EncartSynthese } from "@/components/_commons/ChatUI/EncartSynthese";
import { texteEncarts } from "@/components/_commons/ChatUI/texteEncarts";
import type { EncartOutput } from "@/server/albert/tools/encart";
import { BoutonCopier } from "@/components/_commons/BoutonCopier/BoutonCopier";
import { TableauIndicateursACompleter } from "@/components/_commons/ChatUI/TableauIndicateursACompleter";
import { TableauPvaEnCours } from "@/components/_commons/ChatUI/TableauPvaEnCours";
import {
  choixPresentes,
  copyExportNames,
  dernieresSuites,
  llmCallIdOf,
} from "@/components/_commons/ChatUI/assistantEvents";
import { useChatTracking } from "@/components/_commons/ChatUI/ChatContext";
import { useQueryClient } from "@tanstack/react-query";
import { textWithCachedPersons } from "@/components/_commons/ChatUI/persons/textWithCachedPersons";
import { TableauPersonnes } from "@/components/_commons/ChatUI/TableauPersonnes";

const TYPES_ENCART: Record<string, EncartOutput["type"]> = {
  "tool-rediger_synthese_territoire": "synthese",
  "tool-rediger_comparaison_territoires": "comparaison",
  "tool-rediger_synthese_chantier": "synthese_chantier",
};

// Avant le premier résultat de l'outil : l'en-tête de l'encart, sans texte.
const encartEnAttente = ({
  type,
  input,
}: {
  type: string;
  input: { jalon?: number } | undefined;
}): EncartOutput => ({
  type: TYPES_ENCART[type] ?? "synthese",
  jalon: input?.jalon ?? new Date().getFullYear(),
  date_redaction: new Date().toISOString(),
  markdown: "",
  termine: false,
});

export const AssistantMessage = memo(function AssistantMessage({
  message,
  isStreaming,
  etat = null,
  afficherChoix = false,
  evaluation,
}: {
  message: PiloteUIMessage;
  isStreaming: boolean;
  /** Ce que l'assistant est en train de faire, affiché sous sa signature. */
  etat?: EtatAssistant | null;
  /** Rend la question à choix (clarify_with_choices) dans le fil. */
  afficherChoix?: boolean;
  /** Boutons d'évaluation à afficher à côté des boutons de copie. */
  evaluation?: ReactNode;
}) {
  const rootRef = useRef<HTMLDivElement>(null);
  const parts = message.parts ?? [];
  const sources = parts.filter(estSourcePart);
  const consultationCentreAide = derniereConsultationCentreAide(parts);
  const suites = dernieresSuites(parts);

  const dernierChoix = parts.reduce<ReturnType<typeof choixPresentes>>(
    (dernier, part) => choixPresentes(part) ?? dernier,
    null,
  );

  const hasText = parts.some(
    (part) => part.type === "text" && part.text.trim().length > 0,
  );

  const copyExports = copyExportNames(message);
  const canCopyText = copyExports.includes("export.text");
  const canCopyImage = copyExports.includes("export.dashboard_image");
  const track = useChatTracking();
  const queryClient = useQueryClient();

  const lastTextIndex = parts.reduce<number>(
    (acc, part, index) => (part.type === "text" ? index : acc),
    -1,
  );

  const showSkeleton = isStreaming && !hasText && sources.length > 0;

  const trackedCopy = ({
    name,
    copy,
    success,
    error,
  }: {
    name: (typeof copyExports)[number];
    copy: () => Promise<void>;
    success: string;
    error: string;
  }) => {
    const trackCopy = (action: "select" | "success" | "error") =>
      track({
        action,
        name,
        dimensions: { llm_call_id: llmCallIdOf(message) },
      });

    trackCopy("select");
    copy()
      .then(() => {
        trackCopy("success");
        toast.success(success, { duration: 3000 });
      })
      .catch(() => {
        trackCopy("error");
        toast.error(error);
      });
  };

  const copierTexte = () => {
    const texteAvecReferences = [
      ...texteEncarts({ message }),
      extractMessageText(message),
      ...(consultationCentreAide
        ? [
            texteCopieCentreAide({
              output: consultationCentreAide,
              origine: window.location.origin,
            }),
          ]
        : []),
    ].join("\n\n");
    const texte = textWithCachedPersons({
      text: texteAvecReferences,
      queryClient,
    });

    trackedCopy({
      name: "export.text",
      copy: () => copyText({ text: texte }),
      success: "Texte copié dans le presse-papiers",
      error: "Le texte n'a pas pu être copié",
    });
  };

  const copierImage = () => {
    const root = rootRef.current;
    if (root == null) return;

    trackedCopy({
      name: "export.dashboard_image",
      copy: () => copyDashboardImage({ root }),
      success: "Image copiée dans le presse-papiers",
      error: "L'image n'a pas pu être copiée",
    });
  };

  return (
    <div
      className="flex w-full flex-col gap-3 text-[15px] leading-6 text-dsfr-grey-50"
      ref={rootRef}
    >
      <SignatureAssistant etat={etat} />

      {sources.length > 0 && <SourcesConsultees parts={sources} />}

      {showSkeleton && <SkeletonText />}

      {parts.map((part, index) => {
        if (part.type === "text") {
          if (part.text.length === 0) return null;
          return (
            <AssistantMessageText
              key={index}
              streaming={isStreaming && index === lastTextIndex}
              text={part.text}
            />
          );
        }

        if (
          part.type === "tool-rediger_synthese_territoire" ||
          part.type === "tool-rediger_comparaison_territoires" ||
          part.type === "tool-rediger_synthese_chantier"
        ) {
          if (part.state === "output-error") return null;
          return (
            <EncartSynthese
              isStreaming={isStreaming}
              key={index}
              llmCallId={llmCallIdOf(message)}
              output={
                part.state === "output-available"
                  ? part.output
                  : encartEnAttente({ type: part.type, input: part.input })
              }
            />
          );
        }

        if (part.type === "tool-create_dashboard") {
          if (part.state === "output-error") return null;
          if (part.state === "output-available") {
            return <DashboardRender key={index} output={part.output} />;
          }
          return <DashboardLoader key={index} />;
        }

        return null;
      })}

      {!isStreaming && message.metadata?.truncated && (
        <p className="mb-0 text-sm text-dsfr-mention-grey" role="status">
          La réponse a été interrompue : elle dépassait la longueur maximale.
          Précisez votre demande, par exemple un chantier ou un territoire, pour
          obtenir une réponse complète.
        </p>
      )}

      {/* Sous le texte, qui suit l'appel de l'outil dans les parts, et une
          fois ce texte rédigé : l'encart ferme la réponse. */}
      {!isStreaming && consultationCentreAide && (
        <CentreAideEncart output={consultationCentreAide} />
      )}

      {/* Le détail suit la synthèse que le modèle écrit après l'appel de l'outil. */}
      {!isStreaming &&
        parts.map((part) =>
          part.type === "tool-get_indicateurs_a_completer" &&
          part.state === "output-available" &&
          "detail" in part.output &&
          part.output.detail.lignes.length > 0 ? (
            <TableauIndicateursACompleter
              detail={part.output.detail}
              key={part.toolCallId}
            />
          ) : part.type === "tool-get_propositions_en_cours" &&
            part.state === "output-available" &&
            "detail" in part.output &&
            part.output.detail.lignes.length > 0 ? (
            <TableauPvaEnCours
              detail={part.output.detail}
              key={part.toolCallId}
            />
          ) : null,
        )}

      {/* Le tableau est la réponse : il s'affiche dès le résultat de l'outil,
          sans attendre la phrase que le modèle écrit ensuite. */}
      {parts.map((part) =>
        part.type === "tool-get_personnes" &&
        part.state === "output-available" &&
        part.output.tableau ? (
          <TableauPersonnes key={part.toolCallId} output={part.output} />
        ) : null,
      )}

      {/* Les choix ferment la réponse, même si le modèle a écrit du texte après
          l'appel. Seule la dernière question compte : les précédentes sont dépassées. */}
      {afficherChoix && dernierChoix && (
        <ChoicesInline
          choices={dernierChoix.choices}
          llmCallId={llmCallIdOf(message)}
          question={dernierChoix.question}
        />
      )}

      {/* Les suites prolongent la réponse : seules les dernières proposées. */}
      {afficherChoix && suites && suites.length > 0 && (
        <ChoicesInline
          choices={suites}
          llmCallId={llmCallIdOf(message)}
          variante="suites"
        />
      )}

      {!isStreaming && (canCopyText || canCopyImage || evaluation) && (
        <div className="flex flex-wrap items-center gap-1">
          {canCopyText && (
            <BoutonCopier
              className="h-7 px-2 text-xs font-medium"
              libelle="Copier le texte de la réponse dans le presse-papiers"
              onClick={copierTexte}
              texte="Copier le texte"
            />
          )}
          {canCopyImage && (
            <BoutonCopier
              className="h-7 px-2 text-xs font-medium"
              libelle="Copier l'image du tableau de bord dans le presse-papiers"
              onClick={copierImage}
              texte="Copier l'image"
            />
          )}
          {evaluation}
        </div>
      )}
    </div>
  );
});
