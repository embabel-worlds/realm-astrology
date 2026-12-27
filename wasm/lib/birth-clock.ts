/*
 * From the time on a clock at the birthplace to an instant, or the reason there is none.
 *
 * This is where a chart is most easily wrong: an hour of error is half a sign or more on the
 * ascendant. So a birth is refused when the clock can't be known, and when a clock showed the same
 * time twice the chart says so.
 */
import { engine } from "./engine.ts";
import { MERGED_ZONES } from "./merged-zones.ts";
import { cityMeanTimeUntil, zoneNames, zoneOffset } from "./zones.ts";

type OffsetAt = typeof zoneOffset;

/**
 * Every instant at which a clock in the zone showed this time, in seconds since 1970, earliest
 * first: usually one, none in an hour the clocks skipped, two in an hour they repeated.
 *
 * An offset is only a candidate if it was in force within 16 hours of the time as read in UTC, and
 * only an answer if it was in force at the instant it leads to.
 */
export function instantsShowing(date: string, time: string, timeZone: string, offsetAt: OffsetAt = zoneOffset): number[] {
  const wall = Date.parse(`${date}T${time}:00Z`) / 1000;
  if (Number.isNaN(wall)) throw new Error(`Not a date and time: ${date} ${time}`);
  const found = new Set<number>();
  for (let hours = -16; hours <= 16; hours += 4) {
    const offset = offsetAt(timeZone, wall + hours * 3600);
    if (offsetAt(timeZone, wall - offset) === offset) found.add(wall - offset);
  }
  return [...found].sort((a, b) => a - b);
}

/* Xinjiang keeps Beijing's time and its own, so either can be the clock a birth there was timed by. */
const XINJIANG_CLOCKS = ["Asia/Shanghai", "Asia/Urumqi", "Asia/Kashgar"];

/*
 * One city's mean time that was the legal time of its whole country, by zone and starting day.
 * Anywhere else such a zone is one city's clock. The dates are the IANA database's, and so are the
 * reasons, in the comments of its files `europe`, `southamerica` and `africa`
 * (https://github.com/eggert/tz).
 *
 *   France, Algeria   law of 14 March 1891: Paris mean time
 *   Ireland           Statutes (Definition of Time) Act 1880: Dublin mean time
 *   Argentina         standard time from 31 October 1894: Cordoba mean time
 *   Liberia           44 minutes 30 seconds behind Greenwich, until 1972; that it began in March 1919
 *                     is the database's date, without a source
 */
const NATIONAL_MEAN_TIME: [zone: string, from: string][] = [
  ["Europe/Paris", "1891-03-16"], ["Africa/Algiers", "1891-03-16"], ["Europe/Dublin", "1880-08-02"],
  ["America/Argentina/", "1894-10-31"], ["Africa/Monrovia", "1919-03-01"],
];

/* Alsace and the Moselle, which kept German time until 1918 and are in Europe/Paris today. */
const wasGerman = (latitude: number, longitude: number): boolean => latitude > 47.4 && latitude < 49.6 && longitude > 5.85 && longitude < 8.3;

export interface Birthplace {
  latitude: number;
  longitude: number;
  timeZone: string;
}

export interface OtherZone {
  zone: string;
  minutes: number;
}

/**
 * Whether the zone given can be the clock this birth was timed by. Returns why not, or the other
 * zone when a place keeps two, or null when there is nothing to say.
 */
export function clockDoubt(place: Birthplace, date: string, time: string, at: number): { refuse: string } | { other: OtherZone } | null {
  const there = engine.zoneAt(place.latitude, place.longitude);
  for (const zone of new Set([place.timeZone, there])) {
    const reason = mergedAway(zone, at) ?? oneCitysClock(zone, place, at);
    if (reason) return { refuse: reason };
  }
  if (there === place.timeZone) return null;
  const theirs = instantsShowing(date, time, there);
  const minutes = theirs.length ? Math.min(...theirs.map((t) => Math.abs(t - at))) / 60 : null;
  if (minutes !== null && minutes <= 1) return null;
  if (minutes !== null && XINJIANG_CLOCKS.includes(there) && XINJIANG_CLOCKS.includes(place.timeZone)) {
    return { other: { zone: there, minutes } };
  }
  return {
    refuse: `the time zone ${place.timeZone} disagrees with what the coordinates ${place.latitude},${place.longitude} imply. ` +
      `They are in ${there}, whose clocks ${minutes === null ? "skipped that time" : `were ${Math.round(minutes)} minutes away`}. ` +
      `The zone has to be the BIRTHPLACE's: an hour of error can be a whole rising sign.`,
  };
}

function mergedAway(zone: string, at: number): string | null {
  const row = MERGED_ZONES.find(([names]) => names.split(" ").includes(zoneNames(zone).asked));
  const inside = row?.[1].split(" ").some((days) => {
    const [from = "", to = ""] = days.split("/");
    return at >= Date.parse(from) / 1000 && at < Date.parse(to) / 1000;
  });
  return inside
    ? `the time zone database no longer carries ${zone}'s own clock for that date, only that of another place which has agreed with it since 1970. ` +
      `The two differed then, and an error of minutes can change the rising sign.`
    : null;
}

/* Before standard time a zone is the mean time of the city it is named for. */
function oneCitysClock(zone: string, place: Birthplace, at: number): string | null {
  if (at >= cityMeanTimeUntil(zone)) return null;
  const minutes = Math.abs(zoneOffset(zone, at) / 60 - place.longitude * 4);
  if (minutes <= 1) return null;
  const { all } = zoneNames(zone);
  const national = NATIONAL_MEAN_TIME.some(([name, from]) => all.some((n) => n.startsWith(name)) && at >= Date.parse(from) / 1000) &&
    !(all.includes("Europe/Paris") && wasGerman(place.latitude, place.longitude));
  return national ? null
    : `the time zone ${zone} was then the mean time of one city, which disagrees with what the coordinates ${place.latitude},${place.longitude} ` +
      `imply by ${Math.round(minutes)} minutes, and nothing in the zone says which clock the birth was timed by. ` +
      `An error of minutes can change the rising sign.`;
}
