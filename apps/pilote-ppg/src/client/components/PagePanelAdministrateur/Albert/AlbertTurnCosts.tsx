import { DateTime } from "luxon";
import { api } from "@/server/framework/trpc/api";
import { Notice } from "@/components/shared/Notice";
import { Table } from "@/components/shared/Table";
import { AlbertSondeStatus } from "@/components/PagePanelAdministrateur/Albert/AlbertSondeStatus";
import {
  formatCount,
  formatMsPerToken,
  formatSeconds,
  isSlow,
  SLOW_MS_PER_OUTPUT_TOKEN,
} from "@/components/PagePanelAdministrateur/Albert/turnCostFormat";
import { clsxm } from "@/utils/clsxm";

const DAYS = 30;

const formatDay = (day: string) =>
  DateTime.fromISO(day).setLocale("fr").toFormat("cccc d LLLL");

const orDash = <TValue,>(
  value: TValue | null,
  format: (value: TValue) => string,
) => (value === null ? "—" : format(value));

/** Le coût des tours de l'assistant, jour par jour (PIL-2084). */
export const AlbertTurnCosts = () => {
  const { data, isLoading } = api.albert.conversations.dailyCosts.useQuery({
    days: DAYS,
  });

  const costs = data ?? [];
  const [latest] = costs;
  const latestIsSlow =
    latest !== undefined && isSlow({ value: latest.medianMsPerOutputToken });

  return (
    <div>
      <AlbertSondeStatus />
      <h2 className="text-xl font-bold text-dsfr-grey-50 mb-1">
        Performances d&apos;Albert
      </h2>
      <p className="text-sm text-dsfr-mention-grey mb-4">
        Médianes des tours de chaque jour, sur les {DAYS} derniers jours. Le
        temps par token écrit mesure la vitesse de l&apos;API : il sépare un
        ralentissement du service d&apos;une régression de l&apos;application.
      </p>

      {latestIsSlow && latest.medianMsPerOutputToken !== null && (
        <Notice
          className="mb-4"
          containerClassName="px-4"
          title="Albert écrit plus lentement que d'habitude."
          variant="warning"
        >
          Le {formatDay(latest.day)}, il a fallu{" "}
          {formatMsPerToken({ value: latest.medianMsPerOutputToken })} par token
          écrit en médiane, pour un seuil à {SLOW_MS_PER_OUTPUT_TOKEN} ms.
        </Notice>
      )}

      {isLoading && (
        <div className="text-sm text-dsfr-mention-grey">Chargement…</div>
      )}
      {!isLoading && costs.length === 0 && (
        <div className="text-sm text-dsfr-mention-grey">
          Aucun tour enregistré sur la période.
        </div>
      )}
      {costs.length > 0 && (
        <Table.Root
          caption="Coût des tours d'Albert par jour"
          captionHidden
          className="text-sm"
        >
          <Table.Header>
            <Table.Row>
              <Table.ColumnHeaderCell>Jour</Table.ColumnHeaderCell>
              <Table.ColumnHeaderCell>Tours</Table.ColumnHeaderCell>
              <Table.ColumnHeaderCell>Durée</Table.ColumnHeaderCell>
              <Table.ColumnHeaderCell>Première sortie</Table.ColumnHeaderCell>
              <Table.ColumnHeaderCell>Par token écrit</Table.ColumnHeaderCell>
              <Table.ColumnHeaderCell>Étapes</Table.ColumnHeaderCell>
              <Table.ColumnHeaderCell>Tokens lus</Table.ColumnHeaderCell>
            </Table.Row>
          </Table.Header>
          <Table.Body>
            {costs.map((cost) => (
              <Table.Row key={cost.day}>
                <Table.RowHeaderCell>{formatDay(cost.day)}</Table.RowHeaderCell>
                <Table.Cell>{formatCount({ value: cost.turns })}</Table.Cell>
                <Table.Cell>
                  {orDash(cost.medianDurationMs, (ms) => formatSeconds({ ms }))}
                </Table.Cell>
                <Table.Cell>
                  {orDash(cost.medianTimeToFirstOutputMs, (ms) =>
                    formatSeconds({ ms }),
                  )}
                </Table.Cell>
                <Table.Cell
                  className={clsxm(
                    isSlow({ value: cost.medianMsPerOutputToken }) &&
                      "font-bold text-dsfr-warning-425",
                  )}
                >
                  {orDash(cost.medianMsPerOutputToken, (value) =>
                    formatMsPerToken({ value }),
                  )}
                </Table.Cell>
                <Table.Cell>
                  {orDash(cost.medianStepCount, (value) =>
                    formatCount({ value }),
                  )}
                </Table.Cell>
                <Table.Cell>
                  {orDash(cost.medianInputTokens, (value) =>
                    formatCount({ value }),
                  )}
                </Table.Cell>
              </Table.Row>
            ))}
          </Table.Body>
        </Table.Root>
      )}
    </div>
  );
};
