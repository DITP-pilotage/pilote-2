import { DateTime } from "luxon";

const PARIS = "Europe/Paris";

/** L'heure de Paris, par exemple « 14 h 00 ». */
export const formatProbeTime = ({ date }: { date: Date }): string =>
  DateTime.fromJSDate(date, { zone: PARIS }).toFormat("H 'h' mm");
