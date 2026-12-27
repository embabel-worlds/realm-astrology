# realm-astrology

Natal charts, transits, and the sky over anything you have a timestamp for — as an
Embabel realm. Keyless, offline for the arithmetic, and auditable against NASA.

```cypher
MATCH (b:BirthMoment {spec: '1962-05-17T14:30|51.5074,-0.1278|Europe/London'})-[:HAS_CHART]->(c:NatalChart)
RETURN c.sunSign, c.moonSign, c.risingSign, c.ascendant
```

```
Taurus   Scorpio   Virgo   20°56' Virgo
```

Nothing was stored first. Pin a birth moment and the chart behind it is computed on
demand — its placements, its aspects, its house cusps, the day's transits, and a
reading by any of four astrologers who disagree with each other.

## What makes it different

**It tells you how good it is.** Every chart carries whether Placidus had to be
abandoned for the latitude (`degradedReason`), whether the birth time could mean another
instant, because a second time zone is defensible or because the clocks went back and that
hour came twice (`tzAmbiguity`), and whether an unknown birth time leaves the Moon's sign
undecided (`moonSignAmbiguous`). A reading is not entitled to say more than the chart
supports, and those fields are what say so — as data, not prose.

**The arithmetic is checkable.** `VERIFIED_BY` audits any chart against NASA JPL
Horizons, live, body by body, in arcseconds:

```cypher
MATCH (b:BirthMoment {spec: '1962-05-17T14:30|51.5074,-0.1278|Europe/London'})-[:VERIFIED_BY]->(c:NasaCheck)
RETURN c.body, c.ourLongitude, c.nasaLongitude, c.agreementArcsec, c.agrees
ORDER BY c.agreementArcsec DESC
```

Measured on that chart: worst disagreement 14.2″ (Neptune), best 0.66″ (Mars), all ten
bodies inside the stated one-arcminute tolerance and all ten in the same sign. No other
astrology surface will let a reader do this, and it is the whole reason to trust the rest.

**It refuses rather than guesses.** A birth time that daylight saving skipped, a zone
that contradicts the coordinates, a birth in years when a zone was only one city's own
time — each is an error with the numbers in it, not a chart that looks fine and is
an hour wrong. An hour is a whole rising sign.

## The spine

```
BirthMoment {spec} ─HAS_CHART────▶ NatalChart
      │            ─HAS_PLACEMENT▶ Placement      every body: sign, degree, house, retrograde
      │            ─HAS_ASPECT───▶ ChartAspect    every read angle, with its orb
      │            ─HAS_CUSP─────▶ HouseCusp      the twelve cusps and how wide each house is
      │            ─VERIFIED_BY──▶ NasaCheck      the arithmetic, audited against JPL
      ▲
      │ chartSpec
BirthRecord (stored, yours) ─────▶ the same four

TransitDay {spec = <birth>@YYYY-MM-DD} ─HAS_TRANSIT──▶ Transit
SkyMoment {instant}                    ─HAS_POSITION─▶ SkyPosition
PlaceQuery {name}                      ─RESOLVES_TO──▶ Birthplace
ReadingRequest {<birth>#<reader>#<scope>} ─HAS_READING▶ Reading
```

The key grammar is `date[Thh:mm]|lat,lon|IANA zone`. Drop the time and the chart comes
back with no houses rather than inventing them. The zone is the **birthplace's** — use
`FindBirthplace` to get it, and the `birthSpec` verb to assemble the key, so a reader's
own zone can never be quietly substituted.

## The astrologers

Four readers, and the point is that they disagree. One chart read by all four, side by
side, is a single query:

```cypher
UNWIND ['hypatia','juno','mercer','cassius'] AS who
MATCH (q:ReadingRequest {spec: $chart + '#' + who + '#natal'})-[:HAS_READING]->(r:Reading)
RETURN r.astrologerName, r.reading
```

| | |
|---|---|
| **Hypatia** | Hellenistic traditionalist. Opens with sect, weighs by dignity and angularity before aspect, and will tell you which planet is the malefic contrary to sect. |
| **Juno** | Psychological, Jung through Rudhyar to Greene. Finds the one configuration that organises the chart, offers an image, and asks whether you recognise it. |
| **Mercer** | The daily column, done well. One real configuration, one useful thought, short, and committed to a situation you could actually test. |
| **Cassius** | An observational astronomer. Exact about the geometry, exact about what it does not show, and not interested in sneering at a two-thousand-year symbolic system. |

Each is both a `personalities/` bundle — so `/focus astrology` puts one in front of you
in chat — and a prompt brief for the `readChart` verb. The facts are computed and handed
to the model; the `astrology-reading` skill carries the craft. A reading is a judgement
and a position is a fact, so they are separate types with separate caches and the graph
cannot confuse them.

## The sky over your own data

`SkyMoment` is keyed on an instant and nothing else, so anything with a timestamp can be
given a sky — a workflow run, an invoice, a conversation. `SkyWhenThisHappened` in
`views/joins.yml` is that join in its general form: any ISO instant from any realm's data, and the
positions above it. A join to another realm's records — CI runs, deals, messages — belongs in a
realm that composes the two, so this one depends on nothing else; and a view that reports a
correlation found that way should show its base rate beside it. Mercury is retrograde about a fifth
of all time, so a fifth of anything happening under it means nothing happened.

## The Wheel

`apps/the-wheel.html`, served at `/apps/astrology/the-wheel.html`: the chart drawn as an SVG wheel
with the house spokes, the aspect lines and every body on its own degree, beside the placements, the
aspects, the cusps, today's transits and the NASA audit. Each panel is one saved view; today's date
is computed in the page, never baked in.

It also carries the conversation. Pick a reader and ask — each of the four keeps their own thread,
and every answer is grounded in the chart on screen. That goes through the realm's own
`askAstrologer` verb rather than the host's chat helper, deliberately: the host session is per-user
and broadcast to every surface you have open, so it can wear one persona at a time, and four readers
disagreeing needs four threads that leave your assistant conversation alone. Being a verb also means
the conversation is a REST call and a `code_mode` one-liner, not an app feature.

The page explains itself behind a footer link — the data model, the view behind each panel, what each
honesty chip means, what an empty panel means, and what the appliance did there that a conventional
stack could not.

## How it is built

| | |
|---|---|
| positions | [astronomy-engine](https://github.com/cosinekitty/astronomy) (MIT) — 0.66″ from NASA on Mars |
| houses | this realm's own `wasm/lib/houses.ts`, from the published formulas and astronomy-engine's sidereal time |
| clocks | the [IANA time zone database](https://www.iana.org/time-zones), and [tz-lookup](https://github.com/darkskyapp/tz-lookup) (CC0; its map is made from [OpenStreetMap](https://www.openstreetmap.org/copyright) data, ODbL) for which zone a pair of coordinates is in |
| birthplaces | [Open-Meteo geocoding](https://open-meteo.com/) (CC BY 4.0) — keyless, and returns the IANA zone |
| the audit | [NASA JPL Horizons](https://ssd.jpl.nasa.gov/horizons/) — public domain |

The functions are TypeScript under `wasm/`, built to WebAssembly by the host when the realm is
installed. There is one calculation library, astronomy-engine, small enough to run as WebAssembly. It
is part of that source, in `wasm/vendor/engine.js`, so casting a chart needs no network, no key and
no account. So is the history of every time zone, in `wasm/lib/zone-table.ts`: the runtime has no `Intl`, and a birthplace's zone in 1941 is not a thing
to guess at. The table is made from the IANA time zone database and covers local mean time to
the rules in force today, which it carries on with for later years. A zone that is not in it is refused.

A call has 90 seconds, so each function takes a list only as long as fits comfortably, and refuses a
longer one with the number: 40 charts for `houseCusps`, 15 for `natalChart`, 4 for `placements` and
`aspects`, 4 instants for `skyAt`, 2 for `transits`, one chart for `verifyAgainstNasa` and one reading
for `readChart`. A query over more is split into several calls.

| after changing | run, and commit what it writes |
|---|---|
| a brief, an identity or a metric set | `npm run personas` |
| the version of `astronomy-engine` | `npm run engine`, then `npm run pluto` |
| the version of `tz-lookup` | `npm run engine` |
| the IANA release, from a system's `/usr/share/zoneinfo` | `npm run zones` |

`dist/manifest.json` publishes each function's input and output. It is kept by hand, and a test
holds it to the code.

## Verification

`npm test` runs the battery, with no network:

- **against astro-seek** — the signs and ascendant of a published chart;
- **house cusps** — eight charts against reference values that `scripts/cusps.mjs` works out by another
  method, within 4″;
- **the awkward births** — 21 boundary cases: daylight-saving holes that must throw, polar
  latitudes where Placidus must degrade *and say why*, quarter-hour offsets, date-line
  births, a Sun on a sign boundary;
- **the hour that came twice** — the first is cast, and the chart says so and what the second would be;
- **before standard time** — an 1879 German birth cast in `Europe/Berlin` must be refused,
  because in 1879 that zone is Berlin's own local mean time and the birthplace was 13.5
  minutes of longitude away. Where one city's time was the law for a whole country, as Paris time
  was in France from 1891, the birth is placed by it;
- **time zones** — local mean time, war time, double summer time, the hour a clock skips and the one
  it repeats, and the same local times as Node's own `Intl` around each change.

`npm run test:nasa` asks NASA: every body in three charts spanning 1879 to 2001, fetched live from
Horizons, asserted inside one arcminute. Because JPL is paced, it serialises its thirty
requests and reports a refusal AS a refusal: an earlier version passed each chart alone and failed
two of three together, reporting a rate limit as a position disagreement.

The app ships its own harness, `tests/app.spec.mjs` — 27 Playwright tests driving the real page with
the runtime stubbed from captured live envelopes. It is not optional decoration: it caught the wheel
drawing every body at `NaN`, because the views returned a readable `26°09' Taurus` but no numeric
longitude. Every row count still matched, so curl saw a working app and a browser saw an empty circle.

## What it does not do yet

- **Every clock before 1970.** A zone's history is that of the city it is named for. Where it is known
  not to be the birthplace's, the chart is refused: a zone still on one city's mean time (Oulu in 1905),
  or one whose own history the database has since merged with another's (Amsterdam before May 1940).
  A region that kept a different time from its city is not always known: compare the birth record.
- **No sidereal zodiac and no Vedic reading.** That needs an ayanamsa this realm does not
  compute, and offering one without it would be inventing an offset.

## Install

```
realm_install from path /realms/realm-astrology     # or install from this repo's URL
```

Keyless — there is nothing to configure, and nothing to build first. To check a change:

```
npm install && npm run check
```

## Licence

The realm's own code is Apache-2.0. It includes third-party code and data under their own licences,
in full in `wasm/vendor/LICENSES.txt`:

| Part | Licence |
|---|---|
| [astronomy-engine](https://github.com/cosinekitty/astronomy) | MIT |
| [tz-lookup](https://www.npmjs.com/package/tz-lookup) | CC0-1.0; its map is made from [OpenStreetMap](https://www.openstreetmap.org/copyright) data, ODbL |
| the births in `tests/fixtures/births.ts`, from [deepnatal](https://www.npmjs.com/package/deepnatal) | MIT |

Horizons output is public domain; Open-Meteo's gazetteer is CC BY 4.0.

Astrology has no known mechanism and no reliable evidence behind it. This realm computes a
real configuration of the heavens to arcsecond accuracy and reads a symbolic tradition over
it, and it is careful not to confuse the two. Cassius will tell you so himself.
