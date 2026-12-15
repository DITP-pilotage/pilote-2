import { DateTime } from "luxon";

const PARIS = "Europe/Paris";

/** L'heure de Paris, par exemple « 14 h 00 ». */
export const formatSondeTime = ({ date }: { date: Date }): string =>
  DateTime.fromJSDate(date, { zone: PARIS }).toFormat("H 'h' mm");

const isSameDay = ({ date, now }: { date: Date; now: Date }): boolean =>
  DateTime.fromJSDate(date, { zone: PARIS }).hasSame(
    DateTime.fromJSDate(now, { zone: PARIS }),
    "day",
  );

/**
 * Le moment d'une mesure, avec le jour quand ce n'est pas aujourd'hui :
 * « à 14 h 30 » ou « le 14 décembre à 14 h 30 ».
 */
export const formatSondeMoment = ({
  date,
  now,
}: {
  date: Date;
  now: Date;
}): string => {
  const time = `à ${formatSondeTime({ date })}`;
  if (isSameDay({ date, now })) return time;

  const day = DateTime.fromJSDate(date, { zone: PARIS })
    .setLocale("fr")
    .toFormat("d LLLL");
  return `le ${day} ${time}`;
};

/** Pour « depuis 14 h 30 » ou « depuis le 14 décembre à 14 h 30 ». */
export const formatSondeStart = ({
  date,
  now,
}: {
  date: Date;
  now: Date;
}): string =>
  isSameDay({ date, now })
    ? formatSondeTime({ date })
    : formatSondeMoment({ date, now });
