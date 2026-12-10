import { getToken } from "next-auth/jwt";
import { z } from "zod";
import { configuration } from "@/config";

const sessionEnAttenteSchema = z.object({
  sessionId: z.string().uuid(),
  verificationEmail: z.literal("en_attente"),
  user: z.object({ email: z.string().min(1) }),
});

export type SessionEnAttenteDeCode = { sessionId: string; email: string };

/**
 * Lit le JWT de session dans la requête plutôt que la session exposée au
 * client : le `sessionId` reste côté serveur. Renvoie `null` si aucune
 * vérification n'est en cours pour cette session.
 */
export const sessionEnAttenteDeCode = async (
  request: Request,
): Promise<SessionEnAttenteDeCode | null> => {
  const jeton = await getToken({
    req: request,
    secret: configuration().nextAuth.secret,
    secureCookie: configuration().nextAuth.url.startsWith("https://"),
  });
  const resultat = sessionEnAttenteSchema.safeParse(jeton);
  return resultat.success
    ? { sessionId: resultat.data.sessionId, email: resultat.data.user.email }
    : null;
};
