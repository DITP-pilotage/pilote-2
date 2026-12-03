import { NextApiRequest, NextApiResponse } from "next";
import { getContainer } from "@/server/dependances";
import { presenterEnDonneeIndicateurContrat } from "@/server/chantiers/app/contrats/DonneeIndicateurContrat";
import { getAnneeDateDeBascule } from "@/components/_commons/IndicateursChantier/Bloc/ValeurEtDate/getAnneeDateDeBascule";
import { configuration } from "@/config";

export const handleListerIndicateurs = async ({
  request,
  response,
}: {
  request: NextApiRequest;
  response: NextApiResponse;
}) => {
  const jalon = getAnneeDateDeBascule(
    new Date(),
    configuration().dateBasculeAffichageValeursAnneePrecedente,
  );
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
