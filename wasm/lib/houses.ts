/*
 * The angles and the twelve cusps, for an instant and a place.
 *
 * Written from the published formulas, over astronomy-engine's sidereal time and obliquity:
 *
 *   midheaven, ascendant   where the ecliptic crosses the meridian and the eastern horizon:
 *                          Meeus, Astronomical Algorithms, chapters 13 and 14.
 *   Placidus               a cusp is the degree that has covered a third, or two thirds, of its own
 *                          way from the horizon to the meridian. That way depends on the degree, so
 *                          its right ascension is worked out again until it holds still.
 *   whole sign             the rising sign is the first house; used past 66 degrees of latitude.
 *
 * tests/houses.test.ts holds them to reference values worked out by another method.
 */
import { engine } from "./engine.ts";
import { norm360 } from "./spec.ts";

export const PLACIDUS_LIMIT = 66;
const RADIANS = Math.PI / 180;

export interface Angles {
  ascendant: number;
  midheaven: number;
  houseCusps: number[];
  houseSystem: "placidus" | "whole-sign";
}

export function anglesAt(utc: Date, latitude: number, longitude: number): Angles {
  const time = engine.MakeTime(utc);
  const meridian = norm360(engine.SiderealTime(time) * 15 + longitude);
  const tilt = engine.e_tilt(time).tobl * RADIANS;
  const slope = Math.tan(latitude * RADIANS);
  const midheaven = eclipticAt(meridian, tilt);
  const ascendant = norm360(Math.atan2(
    Math.cos(meridian * RADIANS),
    -(Math.sin(meridian * RADIANS) * Math.cos(tilt) + slope * Math.sin(tilt)),
  ) / RADIANS);

  if (Math.abs(latitude) > PLACIDUS_LIMIT) {
    const first = Math.floor(ascendant / 30) * 30;
    return { ascendant, midheaven, houseSystem: "whole-sign", houseCusps: Array.from({ length: 12 }, (_, i) => (first + i * 30) % 360) };
  }

  /* The cusp this share of the way from the upper meridian down to the eastern horizon. */
  const eastward = (share: number, fromMeridian: number, side: 1 | -1): number => {
    let ra = fromMeridian + side * share * 90;
    for (let i = 0; i < 100; i++) {
      const rises = Math.asin(slope * Math.tan(tilt) * Math.sin(ra * RADIANS)) / RADIANS;
      const next = fromMeridian + side * share * (90 + side * rises);
      const settled = Math.abs(next - ra) < 1e-9;
      ra = next;
      if (settled) break;
    }
    return eclipticAt(ra, tilt);
  };
  /* Houses 11 and 12 are above the horizon, measured on from the midheaven; 3 and 2 are below it,
   * measured back from the lower meridian. The other six are opposite. */
  const eleventh = eastward(1 / 3, meridian, 1);
  const twelfth = eastward(2 / 3, meridian, 1);
  const second = eastward(2 / 3, meridian + 180, -1);
  const third = eastward(1 / 3, meridian + 180, -1);
  const across = (cusp: number): number => norm360(cusp + 180);
  const east = [ascendant, second, third, across(midheaven), across(eleventh), across(twelfth)];
  return { ascendant, midheaven, houseSystem: "placidus", houseCusps: [...east, ...east.map(across)] };
}

/** The ecliptic longitude that has a right ascension, both in degrees. */
const eclipticAt = (ra: number, tilt: number): number =>
  norm360(Math.atan2(Math.sin(ra * RADIANS), Math.cos(ra * RADIANS) * Math.cos(tilt)) / RADIANS);
