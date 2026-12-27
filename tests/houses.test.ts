/*
 * The angles and the cusps, against stored values from elsewhere:
 *
 *   tests/fixtures/cusps.json   worked out by scripts/cusps.mjs, another method with no library.
 *   tests/fixtures/envelopes.json  the 1962 chart's angles as release 0.1.6 of this realm answered
 *                               them, when another library did the houses.
 *   Meeus, Astronomical Algorithms, 2nd ed., examples 12.a and 22.a: the sidereal time and the
 *                               obliquity the houses are counted from.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { chartOf } from "../wasm/lib/chart.ts";
import { engine } from "../wasm/lib/engine.ts";
import { signedArc } from "../wasm/lib/sky.ts";
import { parseMoment } from "../wasm/lib/spec.ts";

const read = (name: string) => JSON.parse(readFileSync(`tests/fixtures/${name}.json`, "utf8"));
const arcsecondsApart = (a: number[], b: number[]) => Math.max(...a.map((x, i) => Math.abs(signedArc(x, b[i]!)) * 3600));

describe("the twelve cusps", () => {
  const { births } = read("cusps") as { births: { place: string; spec: string; utc: string; cusps: number[] }[] };
  it.each(births.map((b) => [b.place, b] as const))("%s, within 4 arcseconds of the reference", (_, birth) => {
    const chart = chartOf(parseMoment(birth.spec));
    expect(chart.utc.toISOString()).toBe(birth.utc.replace("Z", ".000Z"));
    expect(chart.houseSystem).toBe("placidus");
    expect(arcsecondsApart(chart.cusps, birth.cusps)).toBeLessThan(4);
    expect(chart.cusps[0]).toBe(chart.ascendant);
    expect(chart.cusps[9]).toBeCloseTo(chart.midheaven!, 9);
  });

  it("the angles within 15 arcseconds of what release 0.1.6 gave", () => {
    const theirs = read("envelopes").CastChart.data[0] as { ascendantLongitude: number; midheavenLongitude: number };
    const ours = chartOf(parseMoment("1962-05-17T14:30|51.5074,-0.1278|Europe/London"));
    expect(arcsecondsApart([ours.ascendant!, ours.midheaven!], [theirs.ascendantLongitude, theirs.midheavenLongitude])).toBeLessThan(15);
  });

  it("whole signs past the limit, from the rising sign, and Placidus just inside it", () => {
    const at = (latitude: number) => chartOf(parseMoment(`1990-01-10T03:00|${latitude},25.47|Europe/Helsinki`));
    const polar = at(66.1);
    expect(polar.houseSystem).toBe("whole-sign");
    expect(polar.cusps[0]).toBe(Math.floor(polar.ascendant! / 30) * 30);
    expect(polar.cusps.map((c, i) => signedArc(c, polar.cusps[(i + 1) % 12]!))).toEqual(Array(12).fill(30));
    expect(at(66).houseSystem).toBe("placidus");
  });
});

describe("what the houses are counted from, 10 April 1987", () => {
  const midnight = engine.MakeTime(new Date("1987-04-10T00:00:00Z"));
  it("apparent sidereal time, 13h 10m 46.1351s", () => {
    expect(Math.abs(engine.SiderealTime(midnight) * 3600 - (13 * 3600 + 10 * 60 + 46.1351))).toBeLessThan(0.02);
  });
  it("true obliquity, 23 degrees 26' 36.850\"", () => {
    expect(Math.abs(engine.e_tilt(midnight).tobl * 3600 - (23 * 3600 + 26 * 60 + 36.85))).toBeLessThan(0.2);
  });
});
