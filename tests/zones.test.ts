/*
 * The realm's own time zones: what the runtime has instead of `Intl.DateTimeFormat`.
 *
 * Each offset below is from the IANA database's own record. The comparison with Node keeps to
 * zones whose history is settled, because Node's copy of the database changes with its version.
 */
import { describe, expect, it } from "vitest";
import { instantsShowing } from "../wasm/lib/birth-clock.ts";
import { zoneOffset } from "../wasm/lib/zones.ts";

const at = (iso: string) => Date.parse(iso) / 1000;
const clock = (seconds: number) =>
  `${seconds < 0 ? "-" : "+"}${new Date(Math.abs(seconds) * 1000).toISOString().slice(11, 19)}`;

describe("the offset in force", () => {
  it.each([
    ["Europe/London", "1840-06-01T12:00:00Z", "-00:01:15", "local mean time, before 1847"],
    ["Europe/Berlin", "1879-03-14T12:00:00Z", "+00:53:28", "local mean time, before 1893"],
    ["America/New_York", "1880-01-01T00:00:00Z", "-04:56:02", "local mean time, before 1883"],
    ["Europe/London", "1941-07-01T12:00:00Z", "+02:00:00", "double summer time in the war"],
    ["Europe/London", "1970-01-15T12:00:00Z", "+01:00:00", "British Standard Time all year"],
    ["America/New_York", "1943-01-15T12:00:00Z", "-04:00:00", "war time in winter"],
    ["Asia/Shanghai", "1988-07-01T12:00:00Z", "+09:00:00", "China's summer time, 1986 to 1991"],
    ["Asia/Taipei", "1979-08-01T12:00:00Z", "+09:00:00", "Taiwan's summer time of 1979"],
    ["Asia/Kathmandu", "2000-01-01T00:00:00Z", "+05:45:00", "a quarter hour"],
    ["Australia/Lord_Howe", "2026-01-15T00:00:00Z", "+11:00:00", "half an hour of summer time"],
    ["Pacific/Apia", "2011-12-31T12:00:00Z", "+14:00:00", "after Samoa skipped a day"],
    ["Europe/Dublin", "2026-07-15T12:00:00Z", "+01:00:00", "summer under a rule written backwards"],
    ["Australia/Sydney", "2099-01-15T12:00:00Z", "+11:00:00", "southern summer, by the rule"],
    ["Europe/Paris", "2099-07-15T12:00:00Z", "+02:00:00", "northern summer, by the rule"],
    ["europe/london", "2026-07-15T12:00:00Z", "+01:00:00", "a name in another case"],
    ["PST", "2026-01-15T12:00:00Z", "-08:00:00", "a short name Node takes"],
    ["+05:30", "2026-01-15T12:00:00Z", "+05:30:00", "an offset instead of a name"],
  ])("%s at %s is %s: %s", (zone, instant, expected) => {
    expect(clock(zoneOffset(zone, at(instant)))).toBe(expected);
  });

  it.each(["Mars/Olympus", "", " ", "Europe/London ", "Europe", "constructor", "+25:00"])("refuses %j", (zone) => {
    expect(() => zoneOffset(zone, 0)).toThrow(RangeError);
  });
});

describe("against Node", () => {
  const node = (timeZone: string, seconds: number) => {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit",
    }).formatToParts(new Date(seconds * 1000));
    const n = (type: string) => Number(parts.find((p) => p.type === type)!.value);
    return Date.UTC(n("year"), n("month") - 1, n("day"), n("hour"), n("minute"), n("second")) / 1000 - seconds;
  };
  const either = (offsetAt: typeof zoneOffset, date: string, time: string, zone: string) => {
    return instantsShowing(date, time, zone, offsetAt).map((at) => new Date(at * 1000).toISOString()).join(" or ") || "refused";
  };

  /* The days around a change, every half hour: the hour that never was, and the one that came twice. */
  it.each([
    ["America/New_York", ["1883-11-18", "1918-03-31", "1942-02-09", "1945-08-14", "1945-09-30", "2026-03-08", "2026-11-01", "2099-03-08"]],
    ["Europe/London", ["1847-12-01", "1916-05-21", "1941-05-04", "1947-04-13", "1968-02-18", "1971-10-31", "2026-03-29", "2026-10-25", "2099-10-25"]],
    ["Europe/Berlin", ["1893-04-01", "1916-04-30", "1945-05-24", "1980-04-06", "2026-03-29"]],
    ["Australia/Sydney", ["1895-02-01", "1917-01-01", "1942-01-01", "2026-04-05", "2026-10-04", "2099-10-04"]],
    ["Australia/Lord_Howe", ["1981-03-01", "2026-04-05", "2026-10-04"]],
    ["Asia/Tokyo", ["1887-12-31", "1948-05-02", "1951-09-08"]],
    ["Pacific/Apia", ["1892-07-04", "2011-12-30"]],
    ["Asia/Kolkata", ["1906-01-01", "1942-09-01", "1945-10-15"]],
    ["Africa/Johannesburg", ["1892-02-08", "1903-03-01", "1943-03-21"]],
    ["America/Sao_Paulo", ["1914-01-01", "1931-10-03", "2018-11-04"]],
  ])("places the same local times in %s", (zone, days) => {
    for (const day of days) {
      for (const shift of [-1, 0, 1]) {
        const date = new Date(Date.parse(`${day}T00:00:00Z`) + shift * 86_400_000).toISOString().slice(0, 10);
        for (let m = 0; m < 1440; m += 30) {
          const time = `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
          expect(either(zoneOffset, date, time, zone), `${date} ${time}`).toBe(either(node, date, time, zone));
        }
      }
    }
  });
});
