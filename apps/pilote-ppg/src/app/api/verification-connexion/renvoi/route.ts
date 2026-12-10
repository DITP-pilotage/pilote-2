import { sessionEnAttenteDeCode } from "@/server/authentification/infrastructure/nextauth/sessionEnAttenteDeCode";
import { getContainer } from "@/server/dependances";

export async function POST(request: Request) {
  const session = await sessionEnAttenteDeCode(request);
  if (!session) {
    return Response.json(
      { message: "Aucune vérification en cours pour cette session" },
      { status: 409 },
    );
  }

  const resultat = await getContainer(
    "authentification",
  ).cradle.envoyerCodeVerificationConnexionUseCase.execute({
    sessionId: session.sessionId,
    email: session.email,
    maintenant: new Date(),
  });
  return Response.json({ statut: resultat });
}
