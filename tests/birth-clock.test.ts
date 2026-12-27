/*
 * The time on the clock at a birth: the hour that came twice, the years when a zone was one city's
 * own time, and the zones that now carry another place's history.
 */
import { describe, expect, it } from "vitest";
import { askAstrologer, natalChart, readChart } from "../wasm/handlers.ts";
import { chartOf } from "../wasm/lib/chart.ts";
import { anglesAt } from "../wasm/lib/houses.ts";
import { parseMoment, position } from "../wasm/lib/spec.ts";

const cast = (spec: string) => chartOf(parseMoment(spec));

describe("an hour the clocks repeated", () => {
  /* Clocks went back at 01:00 UTC on 25 October 2026 in London and at 06:00 UTC on 1 November in New York. */
  it.each([
    ["London", "2026-10-25T01:30|51.5074,-0.1278|Europe/London", "2026-10-25T00:30Z, when the clocks were at UTC+01:00", "2026-10-25T01:30Z, when the clocks were at UTC+00:00"],
    ["New York", "2026-11-01T01:30|40.7128,-74.006|America/New_York", "2026-11-01T05:30Z, when the clocks were at UTC-04:00", "2026-11-01T06:30Z, when the clocks were at UTC-05:00"],
  ])("%s: casts the first, and says so and what the second would be", (_, spec, first, second) => {
    const chart = cast(spec);
    expect(chart.utc.toISOString().slice(0, 16)).toBe(first.slice(0, 16));
    expect(chart.tzAmbiguity).toContain("The birth time is ambiguous");
    expect(chart.tzAmbiguity).toContain(`uses the first (${first})`);
    expect(chart.tzAmbiguity).toContain(`The second (${second}) would put the ascendant at`);
  });

  it("gives the ascendant the second has", () => {
    const other = anglesAt(new Date("2026-10-25T01:30:00Z"), 51.5074, -0.1278).ascendant;
    const chart = cast("2026-10-25T01:30|51.5074,-0.1278|Europe/London");
    expect(chart.tzAmbiguity).toContain(`put the ascendant at ${position(other)}.`);
    expect(position(chart.ascendant!)).not.toBe(position(other));
  });

  it("reaches the record, and the caveats of a reading and an answer", async () => {
    const spec = "2026-10-25T01:30|51.5074,-0.1278|Europe/London";
    const prompts: string[] = [];
    const ctx = { gateway: { ai: { complete: async ({ prompt }: { prompt: string }) => { prompts.push(prompt); return "Read."; } } } };
    const [chart] = await natalChart({ specs: [spec] }, ctx);
    expect(chart!.tzAmbiguity).toContain("came twice");
    const [reading] = await readChart({ specs: [`${spec}#cassius#natal`] }, ctx);
    const answer = await askAstrologer({ chartSpec: spec, astrologer: "cassius", question: "What is rising?" }, ctx);
    for (const caveats of [reading!.caveats, answer.caveats, prompts]) expect(caveats.join()).toContain("came twice");
  });

  it("says nothing of the hours either side", () => {
    for (const time of ["00:59", "02:00"]) expect(cast(`2026-10-25T${time}|51.5074,-0.1278|Europe/London`).tzAmbiguity).toBeNull();
  });
});

describe("before standard time, and one city's time kept after it", () => {
  /* A legal time for the whole country, so the birth is placed by it. */
  it.each([
    ["Lyon on Paris time", "1900-05-05T10:00|45.76,4.84|Europe/Paris", "1900-05-05T09:50:39.000Z"],
    ["Galway on Dublin time", "1900-05-05T10:00|53.27,-9.05|Europe/Dublin", "1900-05-05T10:25:21.000Z"],
    ["Mendoza on Cordoba time", "1905-05-05T10:00|-32.89,-68.84|America/Argentina/Mendoza", "1905-05-05T14:16:48.000Z"],
    ["Corner Brook on Newfoundland time", "1920-01-05T10:00|48.95,-57.95|America/St_Johns", "1920-01-05T13:30:52.000Z"],
    ["Berlin on its own", "1890-05-05T10:00|52.52,13.37|Europe/Berlin", "1890-05-05T09:06:32.000Z"],
    ["Helsinki on its own", "1905-05-05T10:00|60.17,24.94|Europe/Helsinki", "1905-05-05T08:20:11.000Z"],
  ])("places %s", (_, spec, utc) => {
    expect(cast(spec).utc.toISOString()).toBe(utc);
  });

  /* The zone is one city's clock, and nothing says it was this place's. */
  it.each([
    ["Lyon before the law of 1891", "1890-05-05T10:00|45.76,4.84|Europe/Paris"],
    ["Strasbourg while it was German", "1900-05-05T10:00|48.58,7.75|Europe/Paris"],
    ["Oulu", "1905-05-05T10:00|65.01,25.47|Europe/Helsinki"],
    ["Saint Petersburg, on Moscow's", "1910-05-05T10:00|59.93,30.33|Europe/Moscow"],
    ["Calcutta, on Madras'", "1905-05-05T10:00|22.57,88.36|Asia/Kolkata"],
    ["Boston, on New York's", "1880-05-05T10:00|42.36,-71.06|America/New_York"],
  ])("refuses %s, with the minutes", (_, spec) => {
    expect(() => cast(spec)).toThrow(/Cannot cast .* mean time of one city, .* by \d+ minutes/);
  });

  it("leaves places whose standard time is an odd quarter alone", () => {
    expect(cast("1950-05-05T10:00|-43.95,-176.55|Pacific/Chatham").utc.toISOString()).toBe("1950-05-04T21:15:00.000Z");
    expect(cast("1950-05-05T10:00|-31.68,128.88|Australia/Eucla").utc.toISOString()).toBe("1950-05-05T01:15:00.000Z");
  });
});

describe("a zone that now carries another place's history", () => {
  it.each([
    ["Rotterdam, 1930: Amsterdam was 20 minutes ahead of Brussels", "1930-05-05T10:00|51.92,4.48|Europe/Amsterdam"],
    ["Oslo, July 1963: summer time Berlin did not have", "1963-07-05T10:00|59.91,10.75|Europe/Oslo"],
    ["the same birth under Berlin's name", "1963-07-05T10:00|59.91,10.75|Europe/Berlin"],
    ["Reykjavik, 1950", "1950-01-05T10:00|64.15,-21.94|Atlantic/Reykjavik"],
  ])("refuses %s", (_, spec) => {
    expect(() => cast(spec)).toThrow(/no longer carries/);
  });

  it("casts the days on which the two agreed", () => {
    expect(cast("1963-01-05T10:00|59.91,10.75|Europe/Oslo").utc.toISOString()).toBe("1963-01-05T09:00:00.000Z");
    expect(cast("1955-07-05T10:00|52.37,4.9|Europe/Amsterdam").utc.toISOString()).toBe("1955-07-05T09:00:00.000Z");
  });
});
