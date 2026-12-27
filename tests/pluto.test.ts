/* Pluto from the table, against astronomy-engine integrating the orbit itself. */
import { expect, it } from "vitest";
import { engine } from "../wasm/lib/engine.ts";
import { plutoFrom } from "../wasm/lib/pluto.ts";
import { signedArc } from "../wasm/lib/sky.ts";

it.each(["1801-01-01", "1879-03-14", "1900-07-01", "1930-02-18", "1962-05-17", "1989-09-05", "2026-10-03", "2099-12-31", "2198-06-15"])("is the library's own Pluto within 0.1 arcseconds on %s", (day) => {
  const at = new Date(`${day}T12:00:00Z`);
  const ours = engine.Ecliptic(plutoFrom(at)!);
  const theirs = engine.Ecliptic(engine.GeoVector(engine.Body.Pluto, at, true));
  expect(Math.abs(signedArc(ours.elon, theirs.elon)) * 3600).toBeLessThan(0.1);
  expect(Math.abs(ours.elat - theirs.elat) * 3600).toBeLessThan(0.1);
});

it("is left to the library outside the table", () => {
  expect(plutoFrom(new Date("1700-01-01T00:00:00Z"))).toBeNull();
});
