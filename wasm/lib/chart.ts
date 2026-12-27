/*
 * A chart: where everything was, and which house it fell in.
 *
 * One library does the astronomy: astronomy-engine, whose positions agree with NASA JPL Horizons
 * to 0.6" on Mars and a few arcseconds on the Moon. The angles and houses are worked out from its
 * sidereal time in houses.ts, and the birthplace's clock, which is far more likely to be wrong than
 * any arcsecond, in birth-clock.ts.
 */
import type { Moment } from "./spec.ts";
import type { BodyName, MoonState } from "./sky.ts";
import { clockDoubt, instantsShowing } from "./birth-clock.ts";
import { anglesAt, PLACIDUS_LIMIT } from "./houses.ts";
import { norm360, position, signOf, degreeInSign } from "./spec.ts";
import { BODIES, dailyMotion, latitudeOf, longitudeOf, moonState, signedArc } from "./sky.ts";
import { zoneOffset } from "./zones.ts";

export interface Placement {
  body: BodyName;
  longitude: number;
  latitude: number;
  sign: string;
  degreeInSign: number;
  /** `26°09' Taurus` — the form a published chart states, so the two can be compared by eye. */
  position: string;
  /** 1–12, or null when the birth time is unknown and there are no houses. */
  house: number | null;
  retrograde: boolean;
  dailyMotion: number;
}

export interface Chart {
  spec: string;
  utc: Date;
  timeKnown: boolean;
  /** Worked out when first read, as `moon` is: a caller that wants only the angles need not pay for the sky. */
  readonly placements: Placement[];
  readonly moon: MoonState;
  /** Null when the birth time is unknown: there is no ascendant without one. */
  ascendant: number | null;
  midheaven: number | null;
  /** 12 cusp longitudes, house 1 first. Empty when the birth time is unknown. */
  cusps: number[];
  houseSystem: string | null;
  /** Non-null when Placidus had to be abandoned — the reason belongs in front of the reader. */
  degradedReason: string | null;
  ascendantUnstable: boolean;
  /** Another reading of the birth time that can be defended: a second zone, or an hour the clocks repeated. */
  tzAmbiguity: string | null;
  /** How far the Moon travels on an unknown-time birth day; it may cross a sign. */
  moonUncertaintyDegrees: number | null;
  moonSignAmbiguous: boolean;
  /** What a chart from this key cannot say, and why. Empty when it can say everything. */
  unavailable: { field: string; reason: string }[];
}

/* A chart that can't be stood behind is refused, with the key that caused it in the message. */
export function chartOf(moment: Moment): Chart {
  if (moment.time === null) {
    /* Local noon stands for the day, so the most anything can be out is half a day. */
    const utc = instantOrRefuse(moment, "12:00");
    const from = longitudeOf("Moon", instantOrRefuse(moment, "00:00"));
    const to = longitudeOf("Moon", instantOrRefuse(moment, "23:59"));
    const undecided = signOf(from) !== signOf(to);
    return withSky(utc, [], {
      spec: moment.spec,
      utc,
      timeKnown: false,
      ascendant: null,
      midheaven: null,
      cusps: [],
      houseSystem: null,
      degradedReason: null,
      ascendantUnstable: false,
      tzAmbiguity: null,
      moonUncertaintyDegrees: Number(Math.abs(signedArc(from, to)).toFixed(2)),
      moonSignAmbiguous: undecided,
      unavailable: [
        { field: "ascendant", reason: "the rising sign depends on the time of birth" },
        { field: "midheaven", reason: "it depends on the time of birth" },
        { field: "houses", reason: "they are counted from the ascendant, which needs the time of birth" },
        ...(undecided ? [{ field: "moonSign", reason: `the Moon went from ${signOf(from)} to ${signOf(to)} that day; the sign given is its place at local noon` }] : []),
      ],
    });
  }

  const utc = instantOrRefuse(moment, moment.time);
  const doubt = clockDoubt(moment, moment.date, moment.time, utc.getTime() / 1000);
  if (doubt && "refuse" in doubt) throw new Error(`Cannot cast ${moment.spec}: ${doubt.refuse}`);
  const angles = anglesAt(utc, moment.latitude, moment.longitude);
  const polar = angles.houseSystem === "whole-sign";
  const doubts = [
    doubt && `Zone ${moment.timeZone} was used; ${doubt.other.zone} is also defensible for these coordinates, a difference of ${doubt.other.minutes} minutes. Confirm which was in force at the birthplace.`,
    repeatedHour(moment, moment.time),
  ].filter(Boolean);
  return withSky(utc, angles.houseCusps, {
    spec: moment.spec,
    utc,
    timeKnown: true,
    ascendant: angles.ascendant,
    midheaven: angles.midheaven,
    cusps: angles.houseCusps,
    houseSystem: angles.houseSystem,
    degradedReason: polar ? degradationReason(moment, angles.houseSystem) : null,
    ascendantUnstable: polar,
    tzAmbiguity: doubts.length ? doubts.join(" ") : null,
    moonUncertaintyDegrees: null,
    moonSignAmbiguous: false,
    unavailable: [],
  });
}

function withSky(utc: Date, cusps: number[], rest: Omit<Chart, "placements" | "moon">): Chart {
  let placements: Placement[] | undefined;
  let moon: MoonState | undefined;
  return {
    ...rest,
    get placements() { return (placements ??= placementsAt(utc, cusps)); },
    get moon() { return (moon ??= moonState(utc)); },
  };
}

function instantOrRefuse(m: Moment, time: string): Date {
  const [at] = instantsShowing(m.date, time, m.timeZone);
  if (at === undefined) {
    throw new Error(
      `Cannot cast ${m.spec}: there was no such local time as ${m.date} ${time} in ${m.timeZone}. ` +
      `The clocks went forward over it, so no instant corresponds to it.${m.time ? " Check the hour." : ""}`,
    );
  }
  return new Date(at * 1000);
}

/*
 * When the clocks went back, an hour of the day came twice, and a birth in it has two charts. The
 * first is cast, and this says so, and what the second would have been.
 */
function repeatedHour(m: Moment, time: string): string | null {
  const [first, second] = instantsShowing(m.date, time, m.timeZone);
  if (first === undefined || second === undefined) return null;
  const told = (at: number) => `${new Date(at * 1000).toISOString().slice(0, 16)}Z, when the clocks were at ${utcOffset(zoneOffset(m.timeZone, at))}`;
  const otherAscendant = anglesAt(new Date(second * 1000), m.latitude, m.longitude).ascendant;
  return `The birth time is ambiguous: the clocks went back that day, so ${time} on ${m.date} came twice in ${m.timeZone}. ` +
    `This chart uses the first (${told(first)}). The second (${told(second)}) would put the ascendant at ${position(otherAscendant)}. ` +
    `Confirm which it was.`;
}

function utcOffset(seconds: number): string {
  const size = Math.abs(seconds);
  const [h, min, s] = [Math.floor(size / 3600), Math.floor(size / 60) % 60, size % 60].map((n) => String(n).padStart(2, "0"));
  return `UTC${seconds < 0 ? "-" : "+"}${h}:${min}${s === "00" ? "" : `:${s}`}`;
}

/*
 * Why the house system was abandoned, in English and from this realm's own facts. The engine
 * gives up inside the polar circles, where Placidus is undefined; `ascendantUnstable` carries the
 * separate and stranger consequence, so this says only the one thing.
 */
function degradationReason(m: Moment, houseSystem: string): string {
  return `Placidus houses are undefined inside the polar circles, so ${houseSystem} houses were used ` +
    `instead: the birthplace latitude is ${Math.abs(m.latitude).toFixed(2)}\u00b0, beyond the ${PLACIDUS_LIMIT}\u00b0 limit. ` +
    `House positions here are a convention, not a measurement.`;
}

function placementsAt(utc: Date, cusps: number[]): Placement[] {
  return BODIES.map((body) => {
    const longitude = longitudeOf(body, utc);
    const motion = dailyMotion(body, utc);
    return {
      body,
      longitude,
      latitude: latitudeOf(body, utc),
      sign: signOf(longitude),
      degreeInSign: degreeInSign(longitude),
      position: position(longitude),
      house: houseOf(longitude, cusps),
      retrograde: body !== "Sun" && body !== "Moon" && motion < 0,
      dailyMotion: motion,
    };
  });
}

/*
 * Which house a longitude falls in, from the cusps. Houses are unequal under Placidus and the
 * twelfth wraps past 0° Aries, so the test is "how far round from this cusp" rather than a
 * comparison of the two numbers.
 */
export function houseOf(longitude: number, cusps: number[]): number | null {
  if (cusps.length !== 12) return null;
  for (let i = 0; i < 12; i++) {
    const from = cusps[i] as number;
    const to = cusps[(i + 1) % 12] as number;
    const span = norm360(to - from);
    const into = norm360(longitude - from);
    if (into < (span === 0 ? 360 : span)) return i + 1;
  }
  return null;
}
