import { NextApiRequest, NextApiResponse } from "next";
import { stringify } from "csv-stringify";
import { Options } from "csv-stringify/sync";
import assert from "node:assert/strict";
import { auth } from "@/server/authentification/infrastructure/nextauth/[...nextauth]";
import { Habilitation } from "@/shared/utilisateur/habilitation/Habilitation";
import { configuration } from "@/config";
import { recupererJalon } from "@/components/_commons/IndicateursChantier/Bloc/ValeurEtDate/recupererJalon";
import { getAnneeDateDeBascule } from "@/components/_commons/IndicateursChantier/Bloc/ValeurEtDate/getAnneeDateDeBascule";
import { getContainer } from "@/server/dependances";
import { Maille } from "@/shared/maille/Maille.interface";
import { ExportCsvDesHistoriquesIndicateursUseCase } from "@/server/chantiers/usecases/ExportCsvDesHistoriquesIndicateursUseCase";
import { ecrireCsvEnStreaming } from "@/server/framework/csv/ecrireCsvEnStreaming";

export const handleExportDesHistoriquesIndicateurs = async (
  request: NextApiRequest,
  response: NextApiResponse,
): Promise<void> => {
  const session = await auth(request, response);
  assert(session);

  response.setHeader("Content-Type", "text/csv");

  const jalon = recupererJalon(request.query?.jalon as string | undefined);
  const jalonParDefaut = getAnneeDateDeBascule(
    new Date(),
    configuration().dateBasculeAffichageValeursAnneePrecedente,
  );

  const optionsExport = {
    perimetreIds: request.query.perimetreIds
      ? Array.isArray(request.query.perimetreIds)
        ? request.query.perimetreIds
        : ([request.query.perimetreIds] as string[])
      : [],
    estBarometre: request.query.estBarometre === "true",
    territorialisation: request.query.territorialisation
      ? Array.isArray(request.query.territorialisation)
        ? request.query.territorialisation.map((maille) => maille as Maille)
        : [request.query.territorialisation as Maille]
      : [],
    listeStatuts: request.query.statut
      ? Array.isArray(request.query.statut)
        ? request.query.statut
        : ([request.query.statut] as string[])
      : [],
    listeChantierId: request.query.listeChantierId
      ? (request.query.listeChantierId as string).split(",")
      : [],
    listeMeteos: request.query.meteos
      ? Array.isArray(request.query.meteos)
        ? request.query.meteos
        : ([request.query.meteos] as string[])
      : [],
    listeOptionsExport: request.query.optionsExport
      ? Array.isArray(request.query.optionsExport)
        ? request.query.optionsExport
        : ([request.query.optionsExport] as string[])
      : [],
    territoireCode: request.query.territoireCode as string | undefined,
    estEnAlerteTauxAvancementNonCalculé:
      request.query.estEnAlerteTauxAvancementNonCalculé === "true",
    estEnAlerteÉcart: request.query.estEnAlerteÉcart === "true",
    estEnAlerteBaisse: request.query.estEnAlerteBaisse === "true",
    estEnAlerteMétéoNonRenseignée:
      request.query.estEnAlerteMétéoNonRenseignée === "true",
    estEnAlerteAbscenceTauxAvancementDepartemental:
      request.query.estEnAlerteAbscenceTauxAvancementDepartemental === "true",
    estEnAlertePossedePropositionsValeurAvancement:
      request.query.estEnAlertePossedePropositionsValeurAvancement === "true",
  };

  const headersColumns =
    ExportCsvDesHistoriquesIndicateursUseCase.NOMS_COLONNES(jalon);
  const stringifier = stringify({
    header: true,
    columns: headersColumns,
    delimiter: ";",
    bom: true,
    quoted_string: true,
  } satisfies Options);

  const chunkSize = configuration().export.csvIndicateursChunkSize;

  const habilitation = new Habilitation(session.habilitations);

  const territoireCodes =
    habilitation.récupérerListeTerritoireCodesAccessiblesEnLecture();

  let territoireARecuperer = territoireCodes;

  if (
    optionsExport.territoireCode &&
    optionsExport.territoireCode !== "NAT-FR"
  ) {
    territoireARecuperer = await getContainer("chantiers")
      .resolve("territoireRepository")
      .recupererTerritoireCodesEtTerritoiresCodesEnfantsParTerritoireCode({
        territoireCode: optionsExport.territoireCode,
      });
    territoireARecuperer = territoireARecuperer.filter((territoireCode) =>
      territoireCodes.includes(territoireCode),
    );
  }

  const chantierIds = await getContainer("chantiers")
    .resolve("chantierRepository")
    .récupérerChantierIdsEnLectureOrdonnésParNomAvecOptions(
      habilitation.récupérerListeChantiersIdsAccessiblesEnLecture(),
      optionsExport,
    );

  const exportCsvDesIndicateursUseCase = getContainer("chantiers").resolve(
    "exportCsvDesHistoriquesIndicateursUseCase",
  );

  const { profil } = session;

  async function* genererLignes() {
    for await (const partialResult of exportCsvDesIndicateursUseCase.run({
      chantierIds,
      territoireCodes: territoireARecuperer,
      profil,
      indicateurChunkSize: chunkSize,
      jalon,
      jalonParDefaut,
      optionsExport,
    })) {
      yield* partialResult;
    }
  }

  await ecrireCsvEnStreaming(genererLignes(), stringifier, response);
};
