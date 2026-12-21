import Head from "next/head";
import { GetServerSideProps, InferGetServerSidePropsType } from "next";
import { auth } from "@/server/authentification/infrastructure/nextauth/[...nextauth]";
import { cheminDeRetourSur } from "@/server/authentification/domain/cheminDeRetour";
import { CHEMIN_CONNEXION } from "@/server/authentification/domain/cheminsAuthentification";
import {
  DUREE_VALIDITE_CODE_EN_MINUTES,
  masquerAdresseElectronique,
} from "@/server/authentification/domain/codeVerificationConnexion";
import { PageVerificationEmail } from "@/client/components/PageVerificationEmail/PageVerificationEmail";

type Props = {
  adresseMasquee: string;
  dureeValiditeEnMinutes: number;
  callbackUrl: string;
};

export const getServerSideProps: GetServerSideProps<Props> = async (
  context,
) => {
  const session = await auth(context);
  const parametre = context.query.callbackUrl;
  const callbackUrl =
    cheminDeRetourSur({
      chemin: Array.isArray(parametre) ? parametre[0] : parametre,
    }) ?? "/";

  if (!session) {
    return { redirect: { destination: CHEMIN_CONNEXION, permanent: false } };
  }
  if (!session.verificationEmailEnAttente) {
    return { redirect: { destination: callbackUrl, permanent: false } };
  }

  return {
    props: {
      adresseMasquee: masquerAdresseElectronique(session.user.email),
      dureeValiditeEnMinutes: DUREE_VALIDITE_CODE_EN_MINUTES,
      callbackUrl,
    },
  };
};

const NextPageVerificationEmail = (
  props: InferGetServerSidePropsType<typeof getServerSideProps>,
) => (
  <>
    <Head>
      <title>Vérification de l'adresse électronique - PILOTE</title>
    </Head>
    <PageVerificationEmail {...props} />
  </>
);

export default NextPageVerificationEmail;
