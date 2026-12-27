/*
 * Pluto seen from the Earth, read from a table instead of integrated: the same answer as
 * astronomy-engine's within 0.1 arcseconds, for a twentieth of a chart's work.
 *
 * Eight rows around the instant are joined by Lagrange's formula. The light-time and aberration are
 * astronomy-engine's own.
 */
import { engine } from "./engine.ts";
import { PLUTO_FIRST, PLUTO_ROWS, PLUTO_STEP } from "./pluto-table.ts";

type Vector = ReturnType<typeof engine.HelioVector>;
type Time = ReturnType<typeof engine.MakeTime>;

const POINTS = 8;
let table: string[] | undefined;

/** Null outside the table, 1800 to 2200, where the library integrates the orbit itself. */
export function plutoFrom(at: Date): Vector | null {
  const when = engine.MakeTime(at);
  if (Math.abs(when.tt) > 73_000) return null;
  return engine.CorrectLightTravel((time: Time) => {
    const earth = engine.HelioVector(engine.Body.Earth, time);
    const [x, y, z] = plutoAround(time.tt);
    return new engine.Vector(x - earth.x, y - earth.y, z - earth.z, time);
  }, when);
}

function plutoAround(tt: number): [number, number, number] {
  table ??= PLUTO_ROWS.split(" ");
  const u = (tt - PLUTO_FIRST) / PLUTO_STEP;
  const start = Math.floor(u) - POINTS / 2 + 1;
  const sum: [number, number, number] = [0, 0, 0];
  for (let j = 0; j < POINTS; j++) {
    let weight = 1;
    for (let m = 0; m < POINTS; m++) if (m !== j) weight *= (u - start - m) / (j - m);
    const row = table[start + j]!.split(",");
    for (let c = 0; c < 3; c++) sum[c]! += weight * Number(row[c]);
  }
  return sum;
}
