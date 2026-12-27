/*
 * The battery. Every number here is fetched or computed, never transcribed:
 *
 *   astro-seek  the signs and the ascendant of one chart, as fetched from its site.
 *   boundaries  21 awkward births: a zone that contradicts its coordinates, polar latitudes where
 *               Placidus must degrade and say so. Both are in tests/fixtures/births.ts.
 *
 * The comparison with NASA JPL Horizons needs the network, so it is on its own: tests/nasa.live.test.ts.
 */
import { describe, expect, it } from "vitest";
import { EXTERNAL_CHECKS, FIXTURES } from "./fixtures/births.ts";
import { chartOf } from "../wasm/lib/chart.ts";
import { parseMoment, position } from "../wasm/lib/spec.ts";
import { BODIES } from "../wasm/lib/sky.ts";
import { conditionTable, dignityOf, sectOf } from "../wasm/lib/dignity.ts";

const specOf = (b: { date: string; time: string; timezone: string; latitude: number; longitude: number }) =>
  `${b.date}T${b.time}|${b.latitude},${b.longitude}|${b.timezone}`;

describe("signs and ascendant against astro-seek", () => {
  it.each(EXTERNAL_CHECKS)("the chart $source publishes for $fixtureName", ({ fixtureName, signs }) => {
    const chart = chartOf(parseMoment(specOf(FIXTURES.find((f) => f.name === fixtureName)!.birth)));
    const ours: Record<string, string> = { ascendant: position(chart.ascendant!).split(" ")[1]!.toLowerCase() };
    for (const p of chart.placements) ours[p.body.toLowerCase()] = p.sign.toLowerCase();
    expect(ours).toMatchObject(signs);
  });
});

describe("the awkward births", () => {
  for (const fixture of FIXTURES) {
    it(`${fixture.name} — ${fixture.covers}`, () => {
      const spec = specOf(fixture.birth);
      if (fixture.expectThrows) {
        /* A zone that can't be the birthplace's. Refusing is the whole point. */
        expect(() => chartOf(parseMoment(spec))).toThrow();
        return;
      }
      const chart = chartOf(parseMoment(spec));
      expect(chart.placements).toHaveLength(BODIES.length);
      if (fixture.expectHouseSystem) {
        expect(chart.houseSystem).toBe(fixture.expectHouseSystem);
        /* A degraded chart must say why, or the reader is misled by a house number. */
        if (fixture.expectHouseSystem === "whole-sign") expect(chart.degradedReason).toBeTruthy();
      }
    });
  }
});

describe("a birth time nobody remembers", () => {
  it("gives no ascendant, and says the Moon may be ambiguous", () => {
    const chart = chartOf(parseMoment("1962-05-17|51.5074,-0.1278|Europe/London"));
    expect(chart.timeKnown).toBe(false);
    expect(chart.ascendant).toBeNull();
    expect(chart.cusps).toEqual([]);
    expect(chart.placements.every((p) => p.house === null)).toBe(true);
    expect(chart.unavailable.length).toBeGreaterThan(0);
    expect(chart.moonUncertaintyDegrees).toBeGreaterThan(10);
    expect(chart.unavailable.map((u) => u.field)).toEqual(["ascendant", "midheaven", "houses", "moonSign"]);
    expect(chart.unavailable.at(-1)!.reason).toContain("from Libra to Scorpio");
  });
});

describe("before standard time", () => {
  /*
   * Germany had no standard time until 1893, so tzdata's `Europe/Berlin` for an 1879 date is
   * Berlin's local mean time. Ulm is 13.5 minutes of longitude from Berlin, and the chart is
   * refused with that number in the message — which is the right answer, not a limitation. A
   * silently-cast chart would put the ascendant about 1.6° out and look perfectly convincing.
   */
  it("refuses a pre-1893 German birth cast in Berlin's zone, and says why", () => {
    expect(() => chartOf(parseMoment("1879-03-14T11:30|48.4,10.0|Europe/Berlin")))
      .toThrow(/Cannot cast/);
  });
});

describe("what a reader is told", () => {
  /*
   * An earlier version of this realm passed another library's messages through, so a polar chart
   * explained itself in a language the page could not render and the astrologers were handed it as
   * a caveat. Every string this realm surfaces must be its own.
   */
  const CJK = /[　-鿿＀-￯]/;

  it("explains a degraded house system in English, with the latitude", () => {
    const chart = chartOf(parseMoment("1985-03-10T03:15|78.22,15.65|Arctic/Longyearbyen"));
    expect(chart.houseSystem).toBe("whole-sign");
    expect(chart.degradedReason).toBeTruthy();
    expect(chart.degradedReason!).not.toMatch(CJK);
    expect(chart.degradedReason!).toContain("78.22");
    expect(chart.degradedReason!).toContain("Placidus");
  });

  it("explains a zone that contradicts the coordinates in English", () => {
    try {
      chartOf(parseMoment("1879-03-14T11:30|48.4,10.0|Europe/Berlin"));
      throw new Error("expected a refusal");
    } catch (e) {
      const m = (e as Error).message;
      expect(m).not.toMatch(CJK);
      expect(m).toContain("Europe/Berlin");
      expect(m).toContain("rising sign");
    }
  });

  /*
   * 02:30 on a US spring-forward morning: the clocks went 02:00 to 03:00, so no instant corresponds
   * to this birth time. The births in tests/fixtures/births.ts have no such hole: their one refusal is
   * the zone-versus-coordinates guard below, so the case is stated explicitly here.
   */
  it("explains a local time daylight saving skipped in English", () => {
    try {
      chartOf(parseMoment("2026-03-08T02:30|40.7128,-74.006|America/New_York"));
      throw new Error("expected a refusal");
    } catch (e) {
      const m = (e as Error).message;
      expect(m).not.toMatch(CJK);
      expect(m).toContain("no such local time");
      expect(m).toContain("America/New_York");
    }
  });

  /* The zone guard, which IS a shipped fixture: Taipei's zone with New York's coordinates. */
  it("explains a zone that cannot belong to those coordinates in English", () => {
    const guard = FIXTURES.find((f) => f.expectThrows);
    expect(guard).toBeDefined();
    try {
      chartOf(parseMoment(specOf(guard!.birth)));
      throw new Error("expected a refusal");
    } catch (e) {
      const m = (e as Error).message;
      expect(m).not.toMatch(CJK);
      expect(m).toContain("disagrees with what the coordinates");
    }
  });
});

describe("dignity and sect are computed, not recalled", () => {
  /*
   * Every case here is an error a live reading actually made, in one answer: Saturn in Taurus called
   * "in domicile", Jupiter in Libra "its domicile", Mercury in Cancer "its own domicile", and Mars in
   * Cancer "domiciled ... (its fall)". The table is now in the realm and goes into the prompt as a
   * column; these assertions are what stop it drifting back.
   */
  it("gets the four dignities the model got wrong", () => {
    expect(dignityOf("Saturn", "Taurus")).toBe("peregrine");
    expect(dignityOf("Jupiter", "Libra")).toBe("peregrine");
    expect(dignityOf("Mercury", "Cancer")).toBe("peregrine");
    expect(dignityOf("Mars", "Cancer")).toBe("fall");
  });

  it("knows each classical planet's own signs", () => {
    expect(dignityOf("Saturn", "Capricorn")).toBe("domicile");
    expect(dignityOf("Saturn", "Aquarius")).toBe("domicile");
    expect(dignityOf("Jupiter", "Sagittarius")).toBe("domicile");
    expect(dignityOf("Jupiter", "Pisces")).toBe("domicile");
    expect(dignityOf("Mercury", "Gemini")).toBe("domicile");
    expect(dignityOf("Mercury", "Virgo")).toBe("domicile");
    expect(dignityOf("Mars", "Aries")).toBe("domicile");
    expect(dignityOf("Venus", "Libra")).toBe("domicile");
    expect(dignityOf("Sun", "Leo")).toBe("domicile");
    expect(dignityOf("Moon", "Cancer")).toBe("domicile");
  });

  it("separates exaltation, detriment and fall", () => {
    expect(dignityOf("Sun", "Aries")).toBe("exaltation");
    expect(dignityOf("Sun", "Libra")).toBe("fall");
    expect(dignityOf("Sun", "Aquarius")).toBe("detriment");
    expect(dignityOf("Saturn", "Libra")).toBe("exaltation");
    expect(dignityOf("Mars", "Capricorn")).toBe("exaltation");
    expect(dignityOf("Moon", "Scorpio")).toBe("fall");
  });

  it("gives the moderns no traditional dignity, in any sign", () => {
    for (const body of ["Uranus", "Neptune", "Pluto"]) {
      for (const sign of ["Aries", "Taurus", "Scorpio", "Aquarius", "Pisces"]) {
        expect(dignityOf(body, sign)).toContain("modern");
      }
    }
  });

  it("reads the Sun in the twelfth as ABOVE the horizon, so a day chart", () => {
    /*
     * The twelfth house sits immediately above the ascendant. A live reading called a Sun there
     * "below the horizon", declared a night chart, and inverted every benefic and malefic from it.
     */
    const chart = chartOf(parseMoment("1962-05-17T14:30|51.5074,-0.1278|Europe/London"));
    const sun = chart.placements.find((p) => p.body === "Sun")!;
    expect(sun.house).toBeGreaterThanOrEqual(7);
    const s = sectOf(chart);
    expect(s.kind).toBe("day");
    expect(s.sectLight).toBe("Sun");
    expect(s.beneficOfSect).toBe("Jupiter");
    expect(s.maleficContrary).toBe("Mars");
    expect(s.why).toContain("above the horizon");
  });

  it("assigns the night roles the other way round", () => {
    /* A birth near midnight puts the Sun below the horizon. */
    const chart = chartOf(parseMoment("1962-05-17T01:00|51.5074,-0.1278|Europe/London"));
    const sun = chart.placements.find((p) => p.body === "Sun")!;
    expect(sun.house).toBeLessThanOrEqual(6);
    const s = sectOf(chart);
    expect(s.kind).toBe("night");
    expect(s.sectLight).toBe("Moon");
    expect(s.beneficOfSect).toBe("Venus");
    expect(s.maleficOfSect).toBe("Mars");
    expect(s.maleficContrary).toBe("Saturn");
  });

  it("there is ALWAYS a malefic contrary to sect when sect is known", () => {
    for (const time of ["01:00", "06:00", "09:00", "14:30", "19:00", "23:30"]) {
      const s = sectOf(chartOf(parseMoment(`1962-05-17T${time}|51.5074,-0.1278|Europe/London`)));
      expect(s.known).toBe(true);
      expect(["Mars", "Saturn"]).toContain(s.maleficContrary);
    }
  });

  it("refuses to state sect at all without a birth time", () => {
    const s = sectOf(chartOf(parseMoment("1962-05-17|51.5074,-0.1278|Europe/London")));
    expect(s.known).toBe(false);
    expect(s.kind).toBe("unknown");
    expect(s.maleficContrary).toBeNull();
    expect(s.beneficOfSect).toBeNull();
    expect(s.why).toContain("cannot be determined");
  });

  it("the condition table carries a dignity for every body", () => {
    const chart = chartOf(parseMoment("1962-05-17T14:30|51.5074,-0.1278|Europe/London"));
    const table = conditionTable(chart);
    for (const body of BODIES) expect(table).toContain(body);
    /* Mars at 21 Aries is in its own sign; the table must say so rather than leave it blank. */
    const mars = table.split("\n").find((l) => l.includes("Mars"))!;
    expect(mars).toContain("domicile");
    expect(mars).toMatch(/angular|succedent|cadent/);
  });
});
