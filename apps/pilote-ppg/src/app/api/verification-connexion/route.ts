import { z } from "zod";
import { sessionEnAttenteDeCode } from "@/server/authentification/infrastructure/nextauth/sessionEnAttenteDeCode";
import { unstable_update } from "@/server/authentification/infrastructure/nextauth/[...nextauth]";
import { getContainer } from "@/server/dependances";

const corpsSchema = z.object({
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/),
});

/**
 * Vérifie le code saisi. En cas de succès, la réponse porte déjà le cookie de
 * session à jour : le callback `jwt` relit la base et passe la session à
 * « validée », sans aller-retour du client.
 */
export async function POST(request: Request) {
  const session = await sessionEnAttenteDeCode(request);
  if (!session) {
    return Response.json(
      { message: "Aucune vérification en cours pour cette session" },
      { status: 409 },
    );
  }

  const corps = corpsSchema.safeParse(await request.json().catch(() => null));
  if (!corps.success) {
    return Response.json(
      { message: "Le code doit comporter 6 chiffres." },
      { status: 400 },
    );
  }

  const resultat = await getContainer(
    "authentification",
  ).cradle.verifierCodeVerificationConnexionUseCase.execute({
    sessionId: session.sessionId,
    codeSaisi: corps.data.code,
    maintenant: new Date(),
  });
  if (resultat.statut === "valide") {
    await unstable_update({});
  }
  return Response.json(resultat);
}
