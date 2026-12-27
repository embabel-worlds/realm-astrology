/*
 * Writes wasm/lib/zone-table.ts: every IANA time zone's history, for a runtime that has no
 * `Intl.DateTimeFormat`.
 *
 *   npm run zones [-- <zoneinfo directory>]
 *
 * The input is the IANA time zone database as compiled by its own `zic`: the zoneinfo directory
 * most systems carry at /usr/share/zoneinfo. It must be the database as IANA builds it by default,
 * which is also what Node's `Intl` answers from; some systems (Debian's) add older, less certain
 * histories for places that have shared a zone since 1970, and the check below refuses those.
 * Every move of the clock is kept, back to each place's local mean time, with the rule that
 * continues it, so the table has no last year.
 *
 * Run it when IANA publishes a release that matters, and commit what it writes.
 */
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { ruleOffset } from "../wasm/lib/zone-rule.ts";

const ROOT = process.argv[2] ?? "/usr/share/zoneinfo";
/* Not zones: a placeholder, a default, and copies of the whole tree. */
const SKIP = new Set(["Factory", "posixrules", "localtime", "posix", "right"]);

/** The 64-bit half of one compiled zone file (RFC 9636). */
function read(file) {
  const b = readFileSync(file);
  const counts = (at) => [20, 24, 28, 32, 36, 40].map((n) => b.readUInt32BE(at + n));
  const [ig1, is1, lc1, tc1, ty1, cc1] = counts(0);
  let o = 44 + tc1 * 5 + ty1 * 6 + cc1 + lc1 * 8 + is1 + ig1;
  const [ig, is, lc, tc, ty, cc] = counts(o);
  if (lc) throw new Error(`${file} counts leap seconds; use the "posix" tree.`);
  o += 44;
  const times = Array.from({ length: tc }, (_, i) => Number(b.readBigInt64BE(o + i * 8)));
  o += tc * 8;
  const kinds = Array.from({ length: tc }, (_, i) => b[o + i]);
  o += tc;
  const offsets = Array.from({ length: ty }, (_, i) => b.readInt32BE(o + i * 6));
  o += ty * 6 + cc + is + ig;
  return { first: offsets[0], moves: times.map((at, i) => ({ at, to: offsets[kinds[i]] })), footer: b.toString("latin1", o).trim() };
}

/* `EST5EDT,M3.2.0,M11.1.0` as numbers: see wasm/lib/zone-rule.ts for their order. */
function rule(footer) {
  const name = "(?:<[^>]+>|[A-Za-z]+)";
  const clock = "[+-]?\\d+(?::\\d+){0,2}";
  const m = new RegExp(`^${name}(${clock})(?:${name}(${clock})?,M(\\d+)\\.(\\d)\\.(\\d)(?:/(${clock}))?,M(\\d+)\\.(\\d)\\.(\\d)(?:/(${clock}))?)?$`).exec(footer);
  if (!m) throw new Error(`Cannot read the rule ${footer}`);
  const seconds = (t) => {
    const [h, min = 0, s = 0] = t.replace(/^[+-]/, "").split(":").map(Number);
    return (t.startsWith("-") ? -1 : 1) * (h * 3600 + min * 60 + s);
  };
  const standard = -seconds(m[1]) || 0;
  if (!m[3]) return [standard];
  const summer = m[2] ? -seconds(m[2]) || 0 : standard + 3600;
  return [standard, summer, +m[3], +m[4], +m[5], seconds(m[6] ?? "2"), +m[7], +m[8], +m[9], seconds(m[10] ?? "2")];
}

function encode({ first, moves, footer }) {
  const r = rule(footer);
  /* A move to the offset already in force changes only a name. */
  const kept = [];
  for (const m of moves) if (m.to !== (kept.at(-1)?.to ?? first)) kept.push(m);
  /* Compiled files repeat the rule up to 2037. The table keeps the rule instead. */
  const ruled = (i) => {
    for (let at = kept[i - 1].at; at < kept[i].at; at += 5 * 86400) if (ruleOffset(r, at) !== kept[i - 1].to) return false;
    return ruleOffset(r, kept[i].at - 1) === kept[i - 1].to && ruleOffset(r, kept[i].at) === kept[i].to;
  };
  while (r.length > 1 && kept.length > 1 && ruled(kept.length - 1)) kept.pop();
  if (r.length === 1 && r[0] !== (kept.at(-1)?.to ?? first)) throw new Error(`The rule ${footer} does not continue the history`);
  const offsets = [...new Set([first, ...kept.map((m) => m.to)])];
  let last = 0;
  const times = kept.map((m) => { const d = m.at - last; last = m.at; return d.toString(36); });
  return [offsets.join(","), kept.map((m) => offsets.indexOf(m.to).toString(36)).join(""), times.join(" "), r.length > 1 ? r.join(",") : ""].join("|");
}

const zones = new Map();
(function walk(dir) {
  for (const f of readdirSync(join(ROOT, dir)).sort()) {
    const name = dir ? `${dir}/${f}` : f;
    if (SKIP.has(name)) continue;
    const file = join(ROOT, name);
    if (statSync(file).isDirectory()) walk(name);
    else if (readFileSync(file).toString("latin1", 0, 4) === "TZif") zones.set(name, encode(read(file)));
  }
})("");
/* By default Oslo shares Berlin's history; a build with the extra ones (PACKRATDATA) keeps its own. */
if (zones.get("Europe/Oslo") !== zones.get("Europe/Berlin")) {
  throw new Error(`${ROOT} is not the default build of the database, so it would not agree with Node.`);
}
const version = existsSync(join(ROOT, "tzdata.zi")) ? /^# version (\S+)/.exec(readFileSync(join(ROOT, "tzdata.zi"), "utf8"))?.[1] : null;
if (!version) throw new Error(`${ROOT}/tzdata.zi does not say which IANA release this is.`);

/* Names that share one history are kept once, under the first of them with a place's name. */
const byHistory = new Map();
for (const [name, text] of zones) byHistory.set(text, [...(byHistory.get(text) ?? []), name]);
const rows = [...byHistory].map(([text, names]) => {
  const main = names.find((n) => n.includes("/") && !n.startsWith("Etc/")) ?? names[0];
  return [[main, ...names.filter((n) => n !== main)].join(" "), text];
}).sort((a, b) => (a[0] < b[0] ? -1 : 1));

writeFileSync("wasm/lib/zone-table.ts", `/*
 * GENERATED by scripts/zones.mjs from the IANA time zone database, release ${version}. Do not edit.
 *
 * The database is in the public domain. One row per history: the names that share it, then
 * offsets | which offset each move goes to | when, in seconds since the move before | the rule after.
 * wasm/lib/zones.ts reads it.
 */
export const ZONE_RELEASE = "${version}";

export const ZONE_ROWS: [names: string, history: string][] = [
${rows.map((r) => `  ${JSON.stringify(r)},`).join("\n")}
];
`);
console.log(`wasm/lib/zone-table.ts: IANA ${version}, ${zones.size} names, ${rows.length} histories`);
