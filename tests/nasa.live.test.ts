/*
 * Every body in three charts, against NASA JPL Horizons, live: `npm run test:nasa`.
 *
 * It is not mocked: a cross-check against a recording proves the recording. So it is not part of
 * `npm test`, which needs no network.
 */
import { describe, expect, it } from "vitest";
import { chartOf } from "../wasm/lib/chart.ts";
import { arcseconds, horizonsArgs, parseHorizons } from "../wasm/lib/horizons.ts";
import { BODIES } from "../wasm/lib/sky.ts";
import { parseMoment } from "../wasm/lib/spec.ts";

/*
 * Horizons is paced by its publisher and this battery asks it thirty times — ten bodies for each of
 * three charts. Run flat out, the later requests are refused and the suite reports a position
 * disagreement that is really a rate limit: the first version of this file did exactly that, passing
 * each case alone and failing two of three together.
 *
 * So the requests are serialised through one queue with a gap between them, and a refusal is retried
 * once before being reported AS a refusal. A rate limit must never read as a passing comparison, and
 * it must never read as a wrong ephemeris either.
 */
const SPACING_MS = 1200;
let lastCall = 0;

async function paced<T>(f: () => Promise<T>): Promise<T> {
  const wait = Math.max(0, lastCall + SPACING_MS - Date.now());
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  lastCall = Date.now();
  return f();
}

async function horizons(body: string, at: Date): Promise<{ longitude: number; latitude: number } | null> {
  const args = horizonsArgs(body, at);
  const url = new URL("https://ssd.jpl.nasa.gov/api/horizons.api");
  for (const [k, v] of Object.entries(args)) url.searchParams.set(k, v);
  for (let attempt = 0; attempt < 2; attempt++) {
    const res = await paced(() => fetch(url));
    if (res.ok) {
      const payload = (await res.json()) as { result?: string };
      return payload.result ? parseHorizons(payload.result) : null;
    }
    if (attempt === 0) await new Promise((r) => setTimeout(r, 5000));
    else throw new Error(`Horizons refused ${body} with HTTP ${res.status} — paced out, not a disagreement.`);
  }
  return null;
}

describe("positions against NASA JPL Horizons", () => {
  /*
   * Three charts, chosen to move the error terms: a 19th-century birth (the far end of the
   * ephemeris), a mid-20th-century one, and a recent one.
   *
   * The early one is a LONDON birth deliberately. Before standard time, a zone is a place's own
   * local mean time, so `Europe/Berlin` in 1879 means Berlin's — and a birth at Ulm, 13.5 minutes
   * of longitude away, is refused rather than cast (see "before standard time" below). London sits
   * on the meridian the zone is named for, so there the zone and the place agree.
   */
  const charts = [
    "1879-03-14T11:30|51.5074,-0.1278|Europe/London",
    "1962-05-17T14:30|51.5074,-0.1278|Europe/London",
    "2001-09-11T08:46|40.7128,-74.006|America/New_York",
  ];

  /*
   * One arcminute. The Moon is the binding case — astronomy-engine's own stated accuracy is about
   * an arcminute, and the Moon moves 33 arcseconds in the minute Horizons rounds its label to.
   * A tighter bound would be testing the rounding, not the ephemeris.
   */
  const TOLERANCE_ARCSEC = 60;

  for (const spec of charts) {
    it(`agrees with Horizons on every body: ${spec}`, async () => {
      const chart = chartOf(parseMoment(spec));
      const disagreements: string[] = [];
      for (const body of BODIES) {
        const theirs = await horizons(body, chart.utc);
        expect(theirs, `Horizons returned no row for ${body}`).not.toBeNull();
        const ours = chart.placements.find((p) => p.body === body);
        expect(ours).toBeDefined();
        const off = arcseconds(((ours!.longitude - theirs!.longitude + 540) % 360) - 180);
        if (off > TOLERANCE_ARCSEC) {
          disagreements.push(`${body}: ours ${ours!.longitude.toFixed(5)} vs NASA ${theirs!.longitude.toFixed(5)} (${off.toFixed(1)}")`);
        }
      }
      expect(disagreements, disagreements.join("; ")).toEqual([]);
    }, 300_000);
  }
});
