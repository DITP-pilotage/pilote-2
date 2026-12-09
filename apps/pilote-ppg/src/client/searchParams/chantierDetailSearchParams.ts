import {
  createLoader,
  parseAsInteger,
  parseAsString,
  parseAsStringLiteral,
} from "nuqs/server";
import { maillesInternes } from "@/shared/maille/Maille.interface";

export const loadChantierDetailSearchParams = createLoader({
  jalon: parseAsInteger,
  territoiresCompares: parseAsString,
  maille: parseAsStringLiteral([...maillesInternes]).withDefault(
    "departementale",
  ),
});
