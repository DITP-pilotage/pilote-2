import { $Enums } from "@prisma/client";
import type { MesureSonde } from "@/server/albert/domain/MesureSonde";
import { statusChangeMessage } from "@/server/albert/domain/statusChangeMessage";

// 14 h à Paris
const STARTED_AT = new Date("2026-12-14T13:00:00Z");

const mesure = (values: Partial<MesureSonde>): MesureSonde => ({
  createdAt: new Date("2026-12-14T13:30:00Z"),
  model: "openweight-large",
  durationMs: null,
  timeToFirstOutputMs: null,
  outputTokens: null,
  failureReason: null,
  referenceMs: 4200,
  status: $Enums.sonde_albert_status.PERTURBE,
  ...values,
});

const recovered = (referenceMs: number | null) =>
  mesure({
    createdAt: new Date("2026-12-14T15:30:00Z"),
    durationMs: 4100,
    referenceMs,
    status: $Enums.sonde_albert_status.NORMAL,
  });

describe("statusChangeMessage", () => {
  it.each([
    {
      cas: "une lenteur",
      changed: mesure({ durationMs: 11200 }),
      expected:
        "⚠️ Albert est perturbé depuis 14 h 00\n\nLenteur : 11,2 s en réponse à la sonde, contre 4,2 s d'habitude (× 2,7)\n\nLe bandeau est affiché aux utilisateurs.",
    },
    {
      cas: "une absence de réponse",
      changed: mesure({ failureReason: "TIMEOUT" }),
      expected:
        "⚠️ Albert est perturbé depuis 14 h 00\n\nPanne : aucune réponse en 25 secondes\n\nLe bandeau est affiché aux utilisateurs.",
    },
    {
      cas: "une erreur de l'API",
      changed: mesure({ failureReason: "HTTP_429" }),
      expected:
        "⚠️ Albert est perturbé depuis 14 h 00\n\nPanne : erreur 429 de l'API\n\nLe bandeau est affiché aux utilisateurs.",
    },
    {
      cas: "une réponse inattendue",
      changed: mesure({ failureReason: "UNEXPECTED_OUTPUT" }),
      expected:
        "⚠️ Albert est perturbé depuis 14 h 00\n\nPanne : réponse inattendue\n\nLe bandeau est affiché aux utilisateurs.",
    },
    {
      cas: "une erreur sans code",
      changed: mesure({ failureReason: "UNKNOWN" }),
      expected:
        "⚠️ Albert est perturbé depuis 14 h 00\n\nPanne : erreur inconnue\n\nLe bandeau est affiché aux utilisateurs.",
    },
    {
      cas: "un retour à la normale",
      changed: recovered(4200),
      expected:
        "✅ Albert est revenu à la normale à 16 h 30\n\nPerturbation de 2 h 30. Le bandeau est retiré.",
    },
    {
      cas: "la fin d'une perturbation sans référence",
      changed: recovered(null),
      expected:
        "✅ Albert n'est plus signalé comme perturbé depuis 16 h 30\n\nRéférence en construction : seules les pannes sont détectées pour l'instant.",
    },
  ])("annonce $cas", ({ changed, expected }) => {
    // When
    const result = statusChangeMessage({
      mesure: changed,
      startedAt: STARTED_AT,
      bandeauEnabled: true,
    });

    // Then
    expect(result).toEqual(expected);
  });

  it.each([
    {
      cas: "au début",
      changed: mesure({ failureReason: "TIMEOUT" }),
      expected:
        "⚠️ Albert est perturbé depuis 14 h 00\n\nPanne : aucune réponse en 25 secondes\n\nLe bandeau est désactivé.",
    },
    {
      cas: "à la fin",
      changed: recovered(4200),
      expected:
        "✅ Albert est revenu à la normale à 16 h 30\n\nPerturbation de 2 h 30. Le bandeau est désactivé.",
    },
  ])("dit $cas que le bandeau est désactivé", ({ changed, expected }) => {
    // When
    const result = statusChangeMessage({
      mesure: changed,
      startedAt: STARTED_AT,
      bandeauEnabled: false,
    });

    // Then
    expect(result).toEqual(expected);
  });
});
