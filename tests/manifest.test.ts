/*
 * The host checks every call against dist/manifest.json, input and output, and refuses one that
 * does not match, so the realm's records and the schemas it publishes must agree. Two ways they
 * stopped agreeing: a field with no value sent as null where the schema says string or number,
 * and an optional boolean published as a type the host cannot read at all.
 *
 * dist/manifest.json is kept by hand, so its names are held to wasm/handlers.ts too.
 */
import { readFileSync } from "node:fs";
import { Ajv } from "ajv";
import { describe, expect, it } from "vitest";
import * as handlers from "../wasm/handlers.ts";

const manifest = JSON.parse(readFileSync("dist/manifest.json", "utf8")) as { entries: { namespace: string; name: string; inputSchema: object; outputSchema: object }[] };
const verbs = handlers as unknown as Record<string, (args: unknown, ctx: { gateway: object }) => Promise<unknown>>;
const ajv = new Ajv({ allErrors: true });
const KNOWN = "1962-05-17T14:30|51.5074,-0.1278|Europe/London";
const UNKNOWN = "1962-05-17|51.5074,-0.1278|Europe/London";

const types = (schema: unknown): string[] =>
  !schema || typeof schema !== "object" ? []
    : Object.entries(schema).flatMap(([k, v]) => (k === "type" ? [v as string].flat() : types(v)));

/** A reply as Horizons writes one; the numbers are Mars at KNOWN. */
const HORIZONS = "*****\n Date__(UT)__HR:MN     ObsEcLon    ObsEcLat\n*****\n$$SOE\n 1962-May-17 13:30     21.3856574  -1.0912000\n$$EOE\n*****";

/** Answers each host call the way the host does, a model's answer included. */
const gateway = (reply = "A reading.", horizons: string = HORIZONS) => ({
  openMeteoGeocoding: { geocodeSearch: async () => ({ results: [{ name: "London", latitude: 51.50853, longitude: -0.12574, timezone: "Europe/London" }] }) },
  nasaHorizons: { horizonsLookup: async () => ({ result: horizons }) },
  ai: { complete: async () => ({ text: reply, truncated: false }) },
  kg: { query: async () => ({ rows: [], warnings: [] }) },
  repository: { createEntry: async () => { throw new Error("refused"); } },
});

describe("the published names", () => {
  it("are every exported function, in the astrology namespace", () => {
    expect(manifest.entries.map((e) => `${e.namespace}.${e.name}`).sort()).toEqual(Object.keys(handlers).map((n) => `astrology.${n}`).sort());
  });
});

describe("the published schemas", () => {
  it("use only JSON Schema types", () => {
    const allowed = new Set(["null", "boolean", "object", "array", "number", "integer", "string"]);
    for (const e of manifest.entries) expect(types(e.outputSchema).filter((t) => !allowed.has(t)), e.name).toEqual([]);
  });
});

describe("each function's call and reply, against its own schema", () => {
  it.each([
    ["natalChart", { specs: [KNOWN, UNKNOWN] }],
    ["placements", { specs: [KNOWN, UNKNOWN] }],
    ["aspects", { specs: [KNOWN, UNKNOWN] }],
    ["houseCusps", { specs: [KNOWN] }],
    ["transits", { specs: [`${UNKNOWN}@2026-10-03`] }],
    ["skyAt", { instants: ["2026-10-03T12:00:00Z"] }],
    ["resolveBirthplace", { names: ["London"], count: 20 }],
    ["verifyAgainstNasa", { specs: [KNOWN], bodies: "{filters}" }],
    ["birthSpec", { births: [{ date: "1962-05-17", latitude: 51.5074, longitude: -0.1278, timeZone: "Europe/London" }] }],
    ["readChart", { specs: [`${UNKNOWN}#hypatia#natal`] }],
    ["askAstrologer", { chartSpec: KNOWN, astrologer: "astrid", question: "What now?", conversation: "c1" }],
    ["astrologers", {}],
  ])("%s", async (name, args) => {
    const entry = manifest.entries.find((e) => e.name === name)!;
    const held = (schema: object, value: unknown) => {
      const check = ajv.compile(schema);
      return check(value) ? [] : (check.errors ?? []).map((e) => `${e.instancePath} ${e.message}`);
    };
    expect(held(entry.inputSchema, args), "input").toEqual([]);
    const reply = JSON.parse(JSON.stringify(await verbs[name]!(args, { gateway: gateway() }))) as object;
    expect(held(entry.outputSchema, reply), "output").toEqual([]);
    const rows = [reply].flat() as Record<string, unknown>[];
    expect(rows.length).toBeGreaterThan(0);
    /* A field with no value is left out. */
    for (const r of rows) expect(Object.entries(r).filter(([, v]) => v === null).map(([k]) => k)).toEqual([]);
  });
});

describe("what a function makes of its answers", () => {
  it("the audit compares with the row Horizons gave, and claims nothing without one", async () => {
    const args = { specs: [KNOWN], bodies: ["Mars"] };
    const [mars] = await handlers.verifyAgainstNasa(args, { gateway: gateway() });
    expect(mars).toMatchObject({ body: "Mars", nasaLongitude: 21.385657, agrees: true, sameSign: true });
    const [none] = await handlers.verifyAgainstNasa(args, { gateway: gateway("", "No ephemeris for target") });
    expect(none).not.toHaveProperty("agrees");
    expect(none!.note).toContain("no ephemeris row");
  });

  it("a reading is the model's words, whether the host sends a string or `{ text, truncated }`", async () => {
    const read = async (ai: object) => (await handlers.readChart({ specs: [`${KNOWN}#mercer#natal`] }, { gateway: { ...gateway(), ai } }))[0]!.reading;
    expect(await read({ complete: async () => ({ text: " Taurus Sun. ", truncated: false }) })).toBe("Taurus Sun.");
    expect(await read({ complete: async () => "Taurus Sun." })).toBe("Taurus Sun.");
  });

  it("a request to stop is taken from the model's answer, and one that can't be stored says so", async () => {
    const args = { chartSpec: KNOWN, astrologer: "astrid", question: "Stop persuading me.", conversation: "c1" };
    const said = await handlers.askAstrologer(args, { gateway: gateway('{"askedToStop": true}') });
    expect(said.advocacyStopped).toBe(true);
    expect(said.metricsProblem).toContain("could not store metrics");
  });
});
