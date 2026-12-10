import { signOut } from "next-auth/react";
import { FormEvent, useState } from "react";
import Alerte from "@/components/_commons/Alerte/Alerte";
import { Button } from "@/components/shared/Button";
import { TextField } from "@/components/shared/TextField";
import { CHEMIN_CONNEXION } from "@/server/authentification/domain/cheminsAuthentification";
import {
  MESSAGE_ERREUR_GENERIQUE,
  MessageVerification,
  messageDeRenvoi,
  messageDeVerification,
  resultatRenvoiSchema,
  resultatVerificationSchema,
} from "./messagesVerification";

type PageVerificationEmailProps = {
  adresseMasquee: string;
  dureeValiditeEnMinutes: number;
  callbackUrl: string;
};

const CODE_A_SIX_CHIFFRES = /^\d{6}$/;

export const PageVerificationEmail = ({
  adresseMasquee,
  dureeValiditeEnMinutes,
  callbackUrl,
}: PageVerificationEmailProps) => {
  const [code, setCode] = useState("");
  const [erreurDeSaisie, setErreurDeSaisie] = useState<string | null>(null);
  const [message, setMessage] = useState<MessageVerification | null>(null);
  const [enCours, setEnCours] = useState(false);
  const [redirectionEnCours, setRedirectionEnCours] = useState(false);

  const valider = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setMessage(null);
    const codeSaisi = code.replaceAll(/\s/g, "");
    if (!CODE_A_SIX_CHIFFRES.test(codeSaisi)) {
      setErreurDeSaisie("Le code doit comporter 6 chiffres.");
      return;
    }
    setErreurDeSaisie(null);
    setEnCours(true);
    try {
      const reponse = await fetch("/api/verification-connexion", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: codeSaisi }),
      });
      const resultat = reponse.ok
        ? resultatVerificationSchema.safeParse(await reponse.json())
        : null;
      if (!resultat?.success) {
        setMessage(MESSAGE_ERREUR_GENERIQUE);
        return;
      }
      setMessage(messageDeVerification(resultat.data));
      if (resultat.data.statut === "valide") {
        setRedirectionEnCours(true);
        // La route a déjà passé la session à « validée ». Rechargement complet
        // plutôt que navigation client : la mise en page bascule en espace
        // connecté d'un seul coup, sur la page d'arrivée.
        window.location.assign(callbackUrl);
      }
    } catch {
      setMessage(MESSAGE_ERREUR_GENERIQUE);
    } finally {
      setEnCours(false);
    }
  };

  const renvoyer = async () => {
    setMessage(null);
    try {
      const reponse = await fetch("/api/verification-connexion/renvoi", {
        method: "POST",
      });
      const resultat = reponse.ok
        ? resultatRenvoiSchema.safeParse(await reponse.json())
        : null;
      setMessage(
        resultat?.success
          ? messageDeRenvoi(resultat.data)
          : MESSAGE_ERREUR_GENERIQUE,
      );
    } catch {
      setMessage(MESSAGE_ERREUR_GENERIQUE);
    }
  };

  return (
    <main>
      <div className="w-full mx-auto px-4 lg:px-6 xl:max-w-[78rem] py-20">
        <div className="mx-auto w-full max-w-[38rem]">
          <div className="border-dsfr-grey-925 border bg-white p-6 md:p-8">
            <h1 className="text-h4 md:text-h4-md mb-2 text-center">
              Vérifiez votre adresse électronique
            </h1>
            <p className="text-sm print:text-base text-dsfr-mention-grey mb-8">
              Pour sécuriser votre connexion, nous avons envoyé un code à 6
              chiffres à <strong>{adresseMasquee}</strong>. Il est valable{" "}
              {dureeValiditeEnMinutes} minutes.
            </p>

            {message ? (
              <div role={message.type === "erreur" ? "alert" : "status"}>
                <Alerte
                  classesSupplementaires="mb-8"
                  message={message.texte}
                  type={message.type}
                />
              </div>
            ) : null}

            <form noValidate onSubmit={valider}>
              <TextField
                autoComplete="one-time-code"
                className="mb-6"
                errorMessage={erreurDeSaisie}
                hint="6 chiffres, sans espace"
                id="code-verification"
                inputMode="numeric"
                label="Code reçu par e-mail"
                maxLength={7}
                onChange={(event) => setCode(event.target.value)}
                value={code}
              />
              <Button
                className="w-full justify-center"
                disabled={enCours || redirectionEnCours}
                type="submit"
              >
                Valider
              </Button>
            </form>

            <p className="mt-6 mb-0 text-sm">
              Vous n'avez rien reçu ?{" "}
              <Button onClick={renvoyer} size="sm" variant="link">
                Recevoir un nouveau code
              </Button>
            </p>

            <div className="my-8 h-px bg-dsfr-contrast-grey" />

            <p className="mb-0 text-xs text-dsfr-mention-grey">
              Pour ne plus avoir de code à saisir, connectez-vous avec
              ProConnect.{" "}
              <Button
                onClick={() => signOut({ redirectTo: CHEMIN_CONNEXION })}
                size="sm"
                variant="link"
              >
                Changer de mode de connexion
              </Button>
            </p>
          </div>
        </div>
      </div>
    </main>
  );
};
