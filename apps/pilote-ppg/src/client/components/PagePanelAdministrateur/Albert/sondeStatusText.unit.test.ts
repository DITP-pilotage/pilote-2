import { $Enums } from "@prisma/client";
import { sondeStatusText } from "@/components/PagePanelAdministrateur/Albert/sondeStatusText";
import type { SondeStatus } from "@/server/albert/queries/GetSondeStatusQuery";

const { NORMAL, PERTURBE } = $Enums.sonde_albert_status;

// Le 15 décembre à 16 h, heure de Paris
const NOW = new Date("2026-12-15T15:00:00Z");

const sondeStatus = (values: Partial<SondeStatus> = {}): SondeStatus => ({
  status: NORMAL,
  perturbationStartedAt: null,
  latest: {
    createdAt: new Date("2026-12-15T13:30:00Z"),
    durationMs: 4100,
    failureReason: null,
  },
  reference: { medianMs: 4200, days: 22, since: "2027-01-04" },
  ...values,
});

describe("sondeStatusText", () => {
  it.each([
    {
      cas: "un état normal",
      values: {},
      expected: {
        state: "État : normal.",
        latest: "Dernière mesure à 14 h 30 : 4,1 s.",
      },
    },
    {
      cas: "une perturbation du jour",
      values: {
        status: PERTURBE,
        perturbationStartedAt: new Date("2026-12-15T13:00:00Z"),
        latest: {
          createdAt: new Date("2026-12-15T14:30:00Z"),
          durationMs: 9500,
          failureReason: null,
        },
      },
      expected: {
        state: "Albert est perturbé depuis 14 h 00.",
        latest: "Dernière mesure à 15 h 30 : 9,5 s.",
      },
    },
    {
      cas: "une perturbation commencée la veille",
      values: {
        status: PERTURBE,
        perturbationStartedAt: new Date("2026-12-14T13:00:00Z"),
      },
      expected: {
        state: "Albert est perturbé depuis le 14 décembre à 14 h 00.",
        latest: "Dernière mesure à 14 h 30 : 4,1 s.",
      },
    },
    {
      cas: "une dernière mesure en échec",
      values: {
        latest: {
          createdAt: new Date("2026-12-15T13:30:00Z"),
          durationMs: null,
          failureReason: "TIMEOUT",
        },
      },
      expected: {
        state: "État : normal.",
        latest: "Dernière mesure à 14 h 30 : échec.",
      },
    },
    {
      cas: "une sonde arrêtée depuis la veille",
      values: {
        latest: {
          createdAt: new Date("2026-12-14T13:30:00Z"),
          durationMs: 4100,
          failureReason: null,
        },
      },
      expected: {
        state: "État : normal.",
        latest: "Dernière mesure le 14 décembre à 14 h 30 : 4,1 s.",
      },
    },
    {
      cas: "l'absence de mesure",
      values: { latest: null },
      expected: { state: "Aucune mesure pour l'instant.", latest: null },
    },
  ])("décrit $cas", ({ values, expected }) => {
    // When
    const { state, latest } = sondeStatusText({
      sondeStatus: sondeStatus(values),
      now: NOW,
    });

    // Then
    expect({ state, latest }).toEqual(expected);
  });

  it.each([
    {
      cas: "prête",
      reference: { medianMs: 4200, days: 22, since: "2027-01-04" },
      expected:
        "Référence : 4,2 s, médiane de 22 jours de mesures depuis le 4 janvier.",
    },
    {
      cas: "en construction",
      reference: { medianMs: null, days: 3, since: "2027-01-04" },
      expected:
        "Référence en construction : 3 jours de mesures sur 5. Les lenteurs ne sont pas encore détectées.",
    },
    {
      cas: "au premier jour",
      reference: { medianMs: null, days: 1, since: "2027-01-04" },
      expected:
        "Référence en construction : 1 jour de mesures sur 5. Les lenteurs ne sont pas encore détectées.",
    },
  ])("décrit une référence $cas", ({ reference, expected }) => {
    // When
    const result = sondeStatusText({
      sondeStatus: sondeStatus({ reference }),
      now: NOW,
    });

    // Then
    expect(result.reference).toEqual(expected);
  });
});
