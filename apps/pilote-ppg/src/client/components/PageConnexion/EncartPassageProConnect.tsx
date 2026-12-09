import { Callout } from "@/components/shared/Callout";
import { TextLink } from "@/components/shared/TextLink";

const URL_CENTRE_AIDE_PROCONNECT = "https://proconnect.crisp.help/fr/";

const CLASSES_PARAGRAPHE = "mb-3 text-sm leading-relaxed";

const MiseEnAvant = ({ children }: { children: string }) => (
  <strong className="font-bold text-primary">{children}</strong>
);

/**
 * Explique, au-dessus des boutons, pourquoi PILOTE propose deux modes de
 * connexion pendant la transition vers ProConnect.
 */
export const EncartPassageProConnect = () => (
  <Callout.Root className="mb-8" color="blue">
    <Callout.Icon />
    <Callout.Text>
      {/* Le DSFR fixe la taille des <p> à 16 px : on la ramène à celle des puces. */}
      <p className={CLASSES_PARAGRAPHE}>
        <MiseEnAvant>PILOTE</MiseEnAvant> s'appuie désormais sur{" "}
        <MiseEnAvant>ProConnect</MiseEnAvant> (le service officiel
        d'authentification de l'État), pour gérer la connexion à votre compte.{" "}
        <MiseEnAvant>
          Il renforce la sécurité de l'accès aux données
        </MiseEnAvant>{" "}
        de PILOTE grâce à une validation en deux étapes, et deviendra
        prochainement{" "}
        <MiseEnAvant>l'unique méthode de connexion à PILOTE</MiseEnAvant>.
      </p>
      <p className={CLASSES_PARAGRAPHE}>
        <MiseEnAvant>
          Connectez-vous dès à présent avec cette nouvelle méthode pour vérifier
          que vous ne rencontrez aucune difficulté !
        </MiseEnAvant>
      </p>
      <div className="bg-white p-3">
        <p className="mb-1 text-sm leading-relaxed font-bold text-primary">
          À noter :
        </p>
        <ul className="mb-0 list-disc pl-5">
          <li className="mb-1">
            La méthode de connexion traditionnelle reste active pendant toute la
            période de transition.
          </li>
          <li>
            Pour toute difficulté liée à l'utilisation de ProConnect, n'hésitez
            pas à consulter{" "}
            <TextLink
              href={URL_CENTRE_AIDE_PROCONNECT}
              rel="noopener noreferrer"
              size="sm"
              target="_blank"
              title="le centre d'aide ProConnect - nouvelle fenêtre"
            >
              le centre d'aide
            </TextLink>
            , qui permet aussi de contacter son support.
          </li>
        </ul>
      </div>
    </Callout.Text>
  </Callout.Root>
);
