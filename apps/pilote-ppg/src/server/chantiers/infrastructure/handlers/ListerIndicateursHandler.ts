import { NextApiRequest, NextApiResponse } from "next";
import { getContainer } from "@/server/dependances";
import { presenterEnDonneeIndicateurContrat } from "@/server/chantiers/app/contrats/DonneeIndicateurContrat";
import { recupererJalonParDefaut } from "@/server/utils/recupererJalon";

export const handleListerIndicateurs = async ({
  request,
  response,
}: {
  request: NextApiRequest;
  response: NextApiResponse;
}) => {
  const jalon = recupererJalonParDefaut();
  const listeDonneesIndicateurs = await getContainer("chantiers")
    .resolve("listerDonneesIndicateurParIndicIdUseCase")
    .run({
      indicId: request.query.indicateurId as string,
      jalon,
    });
  response
    .status(200)
    .json(
      presenterEnDonneeIndicateurContrat(
        request.query.chantierId as string,
        jalon,
        listeDonneesIndicateurs,
      ),
    );
};
