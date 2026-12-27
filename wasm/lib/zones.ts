/*
 * What time it was in a place, from the IANA time zone database carried in zone-table.ts.
 *
 * Node answers this with `Intl.DateTimeFormat`; the WebAssembly runtime has no `Intl`. Only the
 * offset of one instant in one zone is here. A name that is not a zone throws, as Intl does, and
 * the chart is refused.
 */
import { ruleOffset } from "./zone-rule.ts";
import { ZONE_ROWS } from "./zone-table.ts";

interface ZoneHistory {
  /** The names that share it. */
  names: string[];
  first: number;
  /** When each move happened, seconds since 1970, and the offset it went to. */
  at: number[];
  to: number[];
  rule: number[];
}

/* Read on first use: a chart needs one zone, and reading them all costs time in the runtime. */
const readZones = new Map<string, ZoneHistory>();

/* Short names Node's Intl takes besides the database's own, and the zone each one means there. */
const SHORT_NAMES: Record<string, string> = {
  act: "australia/darwin", aet: "australia/sydney", agt: "america/argentina/buenos_aires", art: "africa/cairo",
  ast: "america/anchorage", bet: "america/sao_paulo", bst: "asia/dhaka", cat: "africa/maputo", cnt: "america/st_johns",
  cst: "america/chicago", ctt: "asia/shanghai", eat: "africa/addis_ababa", ect: "europe/paris",
  iet: "america/indiana/indianapolis", ist: "asia/kolkata", jst: "asia/tokyo", mit: "pacific/apia", net: "asia/yerevan",
  nst: "pacific/auckland", plt: "asia/karachi", pnt: "america/phoenix", prt: "america/puerto_rico",
  pst: "america/los_angeles", sst: "pacific/guadalcanal", vst: "asia/ho_chi_minh",
};

function zoneHistory(timeZone: string): ZoneHistory {
  const given = timeZone.toLowerCase();
  const wanted = Object.hasOwn(SHORT_NAMES, given) ? SHORT_NAMES[given]! : given;
  const known = readZones.get(wanted);
  if (known) return known;
  const row = /^\S+$/.test(wanted) && ZONE_ROWS.find(([names]) => ` ${names.toLowerCase()} `.includes(` ${wanted} `));
  if (!row) return fixedOffset(timeZone);
  const [offsets = "", moves = "", times = "", rule = ""] = row[1].split("|");
  const offset = offsets.split(",").map(Number);
  let last = 0;
  const history = {
    names: row[0].split(" "),
    first: offset[0]!,
    at: times ? times.split(" ").map((t) => (last += parseInt(t, 36))) : [],
    to: moves.split("").map((m) => offset[parseInt(m, 36)]!),
    rule: rule ? rule.split(",").map(Number) : [],
  };
  readZones.set(wanted, history);
  return history;
}

/* `+05:30`, which Intl also takes as a zone. */
function fixedOffset(timeZone: string): ZoneHistory {
  const m = /^([+-])([01]\d|2[0-3])(?::?([0-5]\d))?$/.exec(timeZone);
  if (!m) throw new RangeError(`Invalid time zone specified: ${timeZone}`);
  const seconds = Number(m[2]) * 3600 + Number(m[3] ?? 0) * 60;
  return { names: [timeZone], first: m[1] === "-" ? -seconds : seconds, at: [], to: [], rule: [] };
}

/** Seconds to add to UTC for the time on the wall in a zone, at an instant in seconds since 1970. */
export function zoneOffset(timeZone: string, at: number): number {
  const zone = zoneHistory(timeZone);
  let low = 0;
  let high = zone.at.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (zone.at[middle]! <= at) low = middle + 1;
    else high = middle;
  }
  if (low === zone.at.length && zone.rule.length) return ruleOffset(zone.rule, at);
  return low === 0 ? zone.first : zone.to[low - 1]!;
}

/** The name asked for, in the database's own spelling, and every name that shares its history. */
export function zoneNames(timeZone: string): { asked: string; all: string[] } {
  const { names } = zoneHistory(timeZone);
  return { asked: names.find((n) => n.toLowerCase() === timeZone.toLowerCase()) ?? names[0]!, all: names };
}

/* Whole tens or quarters of an hour. */
const isStandard = (offset: number): boolean => offset % 600 === 0 || offset % 900 === 0;

/**
 * When a zone stopped being one city's mean time, in seconds since 1970. Mean time follows the
 * sun, so its offset is an odd number of minutes and seconds; the first offset that is a whole
 * number of tens or quarters is a standard time. A zone given as an offset is standard throughout.
 */
export function cityMeanTimeUntil(timeZone: string): number {
  const { first, at, to } = zoneHistory(timeZone);
  if (isStandard(first)) return -Infinity;
  const standard = to.findIndex(isStandard);
  return standard < 0 ? (at.length ? Infinity : -Infinity) : at[standard]!;
}
