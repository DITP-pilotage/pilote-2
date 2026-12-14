import { verifyValeurIsNotNullOrUndefined } from "@/server/utils/VerifyValeurIsNotNullOrUndefined";
import { configuration } from "@/config";
import { getAnneeDateDeBascule } from "@/shared/jalon/getAnneeDateDeBascule";

export const recupererJalonParDefaut = () =>
  getAnneeDateDeBascule(
    new Date(),
    configuration().dateBasculeAffichageValeursAnneePrecedente,
  );

export const recupererJalon = (jalon: string | undefined) =>
  (jalon && !Number.isNaN(jalon) && verifyValeurIsNotNullOrUndefined(+jalon)) ||
  recupererJalonParDefaut();
