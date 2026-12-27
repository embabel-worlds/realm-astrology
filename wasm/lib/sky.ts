/*
 * The sky at an arbitrary instant, from astronomy-engine (MIT, no dependencies).
 *
 * Where everything is, seen from the Earth's centre, at an instant. That is one call per body.
 *
 * Measured against NASA JPL Horizons for Mars at 1962-05-17 13:30 UTC: 21.3855 here against
 * Horizons' 21.3856574, a disagreement of 0.6 arcseconds. `verifyAgainstNasa` re-runs that
 * comparison live, for any chart, rather than asking anyone to take this comment on trust.
 */
import type { Body } from "astronomy-engine";
import { engine } from "./engine.ts";
import { plutoFrom } from "./pluto.ts";
import { norm360 } from "./spec.ts";

/* The classical set, in the order a chart is read: luminaries, then outward from the Sun. */
export const BODIES = [
  "Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Uranus", "Neptune", "Pluto",
] as const;

export type BodyName = (typeof BODIES)[number];

const BODY: Record<BodyName, Body> = {
  Sun: engine.Body.Sun, Moon: engine.Body.Moon, Mercury: engine.Body.Mercury, Venus: engine.Body.Venus, Mars: engine.Body.Mars,
  Jupiter: engine.Body.Jupiter, Saturn: engine.Body.Saturn, Uranus: engine.Body.Uranus, Neptune: engine.Body.Neptune, Pluto: engine.Body.Pluto,
};

/* One position answers for the longitude, the latitude and the motion, so each is computed once. */
const known = new Map<string, { elon: number; elat: number }>();

function eclipticOf(body: BodyName, at: Date): { elon: number; elat: number } {
  const key = `${body}${at.getTime()}`;
  let found = known.get(key);
  if (!found) {
    if (known.size > 2000) known.clear();
    found = engine.Ecliptic((body === "Pluto" ? plutoFrom(at) : null) ?? engine.GeoVector(BODY[body], at, true));
    known.set(key, found);
  }
  return found;
}

/** Apparent geocentric ecliptic longitude, degrees, true ecliptic of date — the astrologer's coordinate. */
export const longitudeOf = (body: BodyName, at: Date): number => norm360(eclipticOf(body, at).elon);

export const latitudeOf = (body: BodyName, at: Date): number => eclipticOf(body, at).elat;

/*
 * Degrees of longitude per day, signed. Retrograde is not a property a body has, it is the sign
 * of this number — so it is measured, over half a day either side, rather than looked up in a
 * table of retrograde windows that would need maintaining.
 *
 * The Sun and Moon never retrograde. Measuring them anyway would be harmless but would invite
 * the reader to wonder, so they are stated.
 */
export function dailyMotion(body: BodyName, at: Date): number {
  if (body === "Sun" || body === "Moon") {
    const h = 6 * 3600_000;
    return signedArc(longitudeOf(body, new Date(at.getTime() - h)), longitudeOf(body, new Date(at.getTime() + h))) * 2;
  }
  const h = 12 * 3600_000;
  return signedArc(longitudeOf(body, new Date(at.getTime() - h)), longitudeOf(body, new Date(at.getTime() + h)));
}

export const isRetrograde = (body: BodyName, at: Date): boolean =>
  body !== "Sun" && body !== "Moon" && dailyMotion(body, at) < 0;

/** The shorter way round from a to b, signed: +ahead, -behind. Degrees. */
export function signedArc(a: number, b: number): number {
  const d = norm360(b - a);
  return d > 180 ? d - 360 : d;
}

export interface SkyBody {
  body: BodyName;
  longitude: number;
  latitude: number;
  dailyMotion: number;
  retrograde: boolean;
}

export const skyOver = (at: Date): SkyBody[] =>
  BODIES.map((body) => ({
    body,
    longitude: longitudeOf(body, at),
    latitude: latitudeOf(body, at),
    dailyMotion: dailyMotion(body, at),
    retrograde: isRetrograde(body, at),
  }));

/*
 * The Moon's phase, as both the number astronomers use (elongation from the Sun) and the name
 * everybody else does. The names are the eight traditional octants; a boundary is a quarter, so
 * the window is narrow deliberately — "waxing gibbous" is a week, "full moon" is about a day.
 */
export interface MoonState {
  elongation: number;
  illuminated: number;
  phase: string;
}

export function moonState(at: Date): MoonState {
  const elongation = norm360(engine.MoonPhase(at));
  const illuminated = engine.Illumination(engine.Body.Moon, at).phase_fraction;
  return { elongation, illuminated, phase: phaseName(elongation) };
}

function phaseName(elongation: number): string {
  const e = norm360(elongation);
  if (e < 11.25 || e >= 348.75) return "new moon";
  if (e < 78.75) return "waxing crescent";
  if (e < 101.25) return "first quarter";
  if (e < 168.75) return "waxing gibbous";
  if (e < 191.25) return "full moon";
  if (e < 258.75) return "waning gibbous";
  if (e < 281.25) return "last quarter";
  return "waning crescent";
}
