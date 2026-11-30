import type { inferRouterOutputs } from "@trpc/server";
import type { appRouter } from "@/server/app/trpc/appRouter";
import {
  formatCount,
  formatMsPerToken,
  formatSeconds,
  isSlow,
  msPerOutputToken,
} from "@/components/PagePanelAdministrateur/Albert/turnCostFormat";
import { clsxm } from "@/utils/clsxm";

type TurnCost = NonNullable<
  NonNullable<
    inferRouterOutputs<
      typeof appRouter
    >["albert"]["conversations"]["recupererPourAdmin"]
  >["llmCalls"][number]["cost"]
>;

const Figure = ({
  label,
  value,
  warning = false,
}: {
  label: string;
  value: string;
  warning?: boolean;
}) => (
  <div className="flex flex-col gap-0.5">
    <dt className="text-[10px] font-semibold uppercase tracking-wider text-dsfr-mention-grey">
      {label}
    </dt>
    <dd
      className={clsxm(
        "text-sm m-0",
        warning ? "font-bold text-dsfr-warning-425" : "text-dsfr-grey-50",
      )}
    >
      {value}
    </dd>
  </div>
);

/** Le coût d'un tour, sous sa réponse dans le détail d'une conversation. */
export const TurnCostSummary = ({ cost }: { cost: TurnCost }) => {
  const speed = msPerOutputToken({
    modelResponseMs: cost.modelResponseMs,
    totalOutputTokens: cost.totalOutputTokens,
  });

  return (
    <section className="bg-dsfr-grey-975 px-4 py-3 rounded-sm">
      <dl className="flex flex-wrap gap-x-6 gap-y-3 m-0">
        {cost.durationMs !== null && (
          <Figure
            label="Durée"
            value={formatSeconds({ ms: cost.durationMs })}
          />
        )}
        <Figure label="Étapes" value={formatCount({ value: cost.stepCount })} />
        {cost.timeToFirstOutputMs !== null && (
          <Figure
            label="Première sortie"
            value={formatSeconds({ ms: cost.timeToFirstOutputMs })}
          />
        )}
        {cost.totalInputTokens !== null && (
          <Figure
            label="Tokens lus"
            value={formatCount({ value: cost.totalInputTokens })}
          />
        )}
        {cost.totalOutputTokens !== null && (
          <Figure
            label="Tokens écrits"
            value={formatCount({ value: cost.totalOutputTokens })}
          />
        )}
        {speed !== null && (
          <Figure
            label="Par token écrit"
            value={formatMsPerToken({ value: speed })}
            warning={isSlow({ value: speed })}
          />
        )}
      </dl>
      {cost.subagentCalls.length > 0 && (
        <ul className="mt-3 mb-0 pl-0 list-none text-xs text-dsfr-mention-grey">
          {cost.subagentCalls.map((call, index) => (
            <li key={index}>
              Sous-agent de <code>{call.tool}</code> :{" "}
              {formatSeconds({ ms: call.duration_ms })},{" "}
              {formatCount({ value: call.input_tokens })} tokens lus,{" "}
              {formatCount({ value: call.output_tokens })} écrits
            </li>
          ))}
        </ul>
      )}
    </section>
  );
};
