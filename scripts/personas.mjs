/*
 * Personas, compiled from their authoring form into wasm/personas.ts, which the handlers import.
 *
 * A handler has no files to read at run time, so the briefs are part of its source. They are still
 * authored as YAML, under personalities/, and the generated file is never edited by hand.
 *
 * Run by `npm run personas`, and by `npm run typecheck` before tsc; commit what it writes.
 *
 * Every check below fails the run. The chat bundle and the brief describe one person and can
 * drift silently; an error is the only thing that actually stops them.
 */
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parse } from "yaml";

const PERSONA_DIR = "personalities";
const FOCUS = join("focuses", "astrology.yml");

const focus = parse(readFileSync(FOCUS, "utf8"));
const wanted = focus.defaultPersona;
if (!wanted) throw new Error(`${FOCUS} declares no defaultPersona; nothing would open by default.`);

/*
 * Metric sets, read once and resolved into the personas that name them. A set is a reusable
 * artifact precisely so two personas can keep the same metrics without retyping them.
 */
const NOTEBOOK_DIR = "notebook";
const TYPES = ["ordinal", "stage", "count", "ratio", "boolean"];
const SCOPES = ["subject", "agent", "conversation"];
const sets = new Map();
if (existsSync(NOTEBOOK_DIR)) {
  for (const file of readdirSync(NOTEBOOK_DIR).sort()) {
    if (!file.endsWith(".yml")) continue;
    const path = join(NOTEBOOK_DIR, file);
    const set = parse(readFileSync(path, "utf8"));
    if (!set?.name) throw new Error(`${path} has no \`name\`.`);
    const declared = set.slots ?? set.metrics;
    if (!Array.isArray(declared) || declared.length === 0) throw new Error(`${path} declares no slots.`);
    for (const m of declared) {
      if (!m.name) throw new Error(`${path}: a metric has no \`name\`.`);
      if (!SCOPES.includes(m.scope)) throw new Error(`${path}: ${m.name} has scope '${m.scope}'; expected one of ${SCOPES.join(", ")}.`);
      if (!TYPES.includes(m.type)) throw new Error(`${path}: ${m.name} has type '${m.type}'; expected one of ${TYPES.join(", ")}.`);
      if (m.default === undefined) throw new Error(`${path}: ${m.name} has no \`default\`.`);
      /* The declaration must be usable: a range for a scale, stages for a stage. */
      if ((m.type === "ordinal" || m.type === "ratio")) {
        if (!Array.isArray(m.range) || m.range.length !== 2) throw new Error(`${path}: ${m.name} is ${m.type} and needs \`range: [min, max]\`.`);
        if (m.default < m.range[0] || m.default > m.range[1]) throw new Error(`${path}: ${m.name} default ${m.default} is outside its range ${JSON.stringify(m.range)}.`);
      }
      if (m.type === "stage") {
        if (!Array.isArray(m.stages) || m.stages.length < 2) throw new Error(`${path}: ${m.name} is a stage and needs two or more \`stages\`.`);
        if (!m.stages.includes(m.default)) throw new Error(`${path}: ${m.name} default '${m.default}' is not one of its stages.`);
      }
    }
    if (sets.has(set.name)) throw new Error(`Two metric sets are called '${set.name}'; a set name is unique across the world.`);
    sets.set(set.name, {
      name: set.name,
      description: set.description ?? null,
      metrics: declared.map((m) => ({
        name: m.name, scope: m.scope, description: m.description ?? null, type: m.type,
        range: m.range ?? null, stages: m.stages ?? null, default: m.default,
      })),
    });
  }
}
if (sets.size) console.log(`notebook sets: ${[...sets.keys()].join(", ")}`);

const personas = [];
for (const slug of readdirSync(PERSONA_DIR).sort()) {
  const dir = join(PERSONA_DIR, slug);
  if (!statSync(dir).isDirectory()) continue;
  const briefFile = join(dir, "brief.yml");
  const identityFile = join(dir, "identity.yml");
  /* A persona with no brief is chat-only, which is legal — it simply is not offered to a verb. */
  if (!existsSync(briefFile)) {
    console.log(`persona ${slug}: chat only (no brief.yml)`);
    continue;
  }
  if (!existsSync(identityFile)) {
    throw new Error(`${briefFile} exists but ${identityFile} does not: a persona needs its display name.`);
  }
  const identity = parse(readFileSync(identityFile, "utf8")) ?? {};
  const brief = parse(readFileSync(briefFile, "utf8")) ?? {};
  if (!identity.name) throw new Error(`${identityFile} has no \`name\`.`);
  if (!identity.description) throw new Error(`${identityFile} has no \`description\`: a picker needs a label per persona.`);
  // `brief` is optional in the contract; this realm calls a model directly, so it needs one.
    if (!brief.brief || !String(brief.brief).trim()) throw new Error(`${briefFile} has no \`brief\`: this realm calls a model directly and the prompt needs the voice.`);
  /* A persona may name metric sets; every one it names must exist. */
  const wantedSets = brief.notebook?.sets ?? [];
  const resolved = wantedSets.map((n) => {
    const set = sets.get(n);
    if (!set) {
      throw new Error(
        `${briefFile} names metric set '${n}', which no file under ${NOTEBOOK_DIR}/ declares. ` +
          `Declared: ${[...sets.keys()].join(", ") || "none"}.`,
      );
    }
    return set;
  });
  const role = brief.notebook?.extraction?.role ?? null;
  if (resolved.length && !role) {
    throw new Error(`${briefFile} declares notebook sets but no \`notebook.extraction.role\`; nothing would update them.`);
  }
  personas.push({
    slug,
    name: String(identity.name),
    tagline: String(identity.description),
    brief: String(brief.brief).trim(),
    isDefault: slug === wanted,
    objective: brief.objective ? String(brief.objective).trim() : null,
    openingMove: brief.openingMove ? String(brief.openingMove).trim() : null,
    metrics: resolved,
    extractionRole: role,
  });
}

if (personas.length === 0) throw new Error(`No persona under ${PERSONA_DIR}/ ships a brief.yml.`);
if (!personas.some((p) => p.isDefault)) {
  throw new Error(
    `${FOCUS} names defaultPersona '${wanted}', which ships no brief.yml. ` +
      `Personas with a brief: ${personas.map((p) => p.slug).join(", ")}.`,
  );
}

/*
 * The default leads, then the rest alphabetically. Ordered HERE so every surface gets the same
 * order from one place, and ordered by the FLAG rather than by name: change
 * focuses/astrology.yml#defaultPersona and the card order follows, with nobody's name written twice.
 *
 * Directory order is alphabetical, which put the Hellenistic traditionalist first — a reasonable
 * listing and the wrong front door.
 */
personas.sort((a, b) => Number(b.isDefault) - Number(a.isDefault) || a.slug.localeCompare(b.slug));

writeFileSync("wasm/personas.ts", `/*
 * GENERATED by scripts/personas.mjs from personalities/ and notebook/. Do not edit.
 * Run \`npm run personas\` after changing a brief.
 */
import type { Persona } from "./lib/personas.ts";

export const PERSONAS: Persona[] = ${JSON.stringify(personas, null, 2)};
`);
console.log(`personas: ${personas.map((p) => p.slug + (p.isDefault ? " (default)" : "") + (p.metrics.length ? ` [${p.metrics.map((s2) => s2.name).join("+")}]` : "")).join(", ")}`);
