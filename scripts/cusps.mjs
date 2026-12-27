/*
 * Writes tests/fixtures/cusps.json: angles and Placidus cusps worked out a second way, to hold
 * wasm/lib/houses.ts to.
 *
 * It shares nothing with the realm: no library, and another method. Sidereal time is the IAU 1982
 * expression and the obliquity the IAU 1980 one, each with the four largest terms of the nutation,
 * as printed in Meeus, Astronomical Algorithms (2nd ed.), chapters 12 and 22. A cusp is found by
 * halving the interval on Placidus' definition itself (a third, or two thirds, of the way from the
 * meridian to the horizon in time) instead of the usual repeated substitution. The ascendant is the
 * same definition at three thirds. The leading terms leave about an arcsecond of error.
 *
 * Run by `node scripts/cusps.mjs`; there is no reason to unless a birth is added.
 */
import { writeFileSync } from "node:fs";

const BIRTHS = [
  ["London, 1962", "1962-05-17T14:30|51.5074,-0.1278|Europe/London", "1962-05-17T13:30:00Z"],
  ["Shanghai, 1988, in summer time", "1988-07-15T14:30|31.23,121.47|Asia/Shanghai", "1988-07-15T05:30:00Z"],
  ["Sydney, 1996, in summer time", "1996-12-25T15:30|-33.87,151.21|Australia/Sydney", "1996-12-25T04:30:00Z"],
  ["Rovaniemi's latitude, 1990, just inside the limit", "1990-01-10T03:00|65.9,25.47|Europe/Helsinki", "1990-01-10T01:00:00Z"],
  ["Quito, 1975, on the equator", "1975-03-02T21:10|-0.18,-78.47|America/Guayaquil", "1975-03-03T02:10:00Z"],
  ["Punta Arenas, 2004", "2004-08-19T06:45|-53.16,-70.92|America/Punta_Arenas", "2004-08-19T10:45:00Z"],
  ["Lyon, 1900, on Paris mean time", "1900-05-05T10:00|45.76,4.84|Europe/Paris", "1900-05-05T09:50:39Z"],
  ["New York, 2050", "2050-07-04T00:05|40.7128,-74.006|America/New_York", "2050-07-04T04:05:00Z"],
];

const RAD = Math.PI / 180;
const turn = (x) => ((x % 360) + 360) % 360;

function sky(utc) {
  const jd = Date.parse(utc) / 86_400_000 + 2_440_587.5;
  const t = (jd - 2_451_545) / 36_525;
  const node = (125.04452 - 1934.136261 * t) * RAD;
  const sun = (280.4665 + 36_000.7698 * t) * RAD;
  const moon = (218.3165 + 481_267.8813 * t) * RAD;
  const inLongitude = (-17.2 * Math.sin(node) - 1.32 * Math.sin(2 * sun) - 0.23 * Math.sin(2 * moon) + 0.21 * Math.sin(2 * node)) / 3600;
  const inTilt = (9.2 * Math.cos(node) + 0.57 * Math.cos(2 * sun) + 0.1 * Math.cos(2 * moon) - 0.09 * Math.cos(2 * node)) / 3600;
  const tilt = 23.43929111 - (46.815 * t + 0.00059 * t * t - 0.001813 * t ** 3) / 3600 + inTilt;
  const mean = 280.46061837 + 360.98564736629 * (jd - 2_451_545) + 0.000387933 * t * t - t ** 3 / 38_710_000;
  return { sidereal: turn(mean + inLongitude * Math.cos(tilt * RAD)), tilt };
}

function cuspsOf(spec, utc) {
  const [latitude, longitude] = spec.split("|")[1].split(",").map(Number);
  const { sidereal, tilt } = sky(utc);
  const meridian = turn(sidereal + longitude);
  const e = tilt * RAD;
  const longitudeAt = (ra) => turn(Math.atan2(Math.sin(ra * RAD), Math.cos(ra * RAD) * Math.cos(e)) / RAD);
  /* How much longer than six hours a degree takes from the meridian to the horizon. */
  const extra = (ra) => Math.asin(Math.tan(latitude * RAD) * Math.tan(e) * Math.sin(ra * RAD)) / RAD;
  const halve = (f) => {
    let [low, high] = [0, 180];
    for (let i = 0; i < 60; i++) { const middle = (low + high) / 2; if (f(middle) > 0) high = middle; else low = middle; }
    return (low + high) / 2;
  };
  const above = (share) => longitudeAt(meridian + halve((x) => x - share * (90 + extra(meridian + x))));
  const below = (share) => longitudeAt(meridian + 180 - halve((x) => x - share * (90 - extra(meridian + 180 - x))));
  const [tenth, eleventh, twelfth, first, second, third] = [longitudeAt(meridian), above(1 / 3), above(2 / 3), above(1), below(2 / 3), below(1 / 3)];
  const east = [first, second, third, tenth + 180, eleventh + 180, twelfth + 180].map(turn);
  return [...east, ...east.map((x) => turn(x + 180))].map((x) => Number(x.toFixed(4)));
}

writeFileSync("tests/fixtures/cusps.json", `${JSON.stringify({
  source: "scripts/cusps.mjs: IAU 1982 sidereal time and IAU 1980 obliquity (Meeus, Astronomical Algorithms, ch. 12 and 22), cusps by bisection of Placidus' definition. Degrees, house 1 first.",
  births: BIRTHS.map(([place, spec, utc]) => ({ place, spec, utc, cusps: cuspsOf(spec, utc) })),
}, null, 1).replace(/\n\s+(-?[\d.]+,?)(?=\n)/g, " $1").replace(/(\d)\n\s+\]/g, "$1]")}\n`);
