# Design: Solar Year Earth pilot (M0+M1)

## Overview

`edu/solar-year/` becomes a static SvelteKit 3 / Svelte 5 / TypeScript app. One scenario store drives every view. A web worker computes results from a small Earth provider (`astronomy-engine` supplies only the Sun's apparent right ascension, declination and Greenwich sidereal time). Our own geometry, event solver, clock and row code does the rest, so the same solver can serve later bodies. A service worker precaches the build for offline use. CI builds, tests and publishes the app next to `poker` on GitHub Pages. M0 builds the fixtures, the provider, the solver and the route shell. M1 adds the views, the St Lucy lesson and both languages.

## Context and constraints

- Requirements REQ-001 to REQ-018 are approved. Open markers A6, A7, the M0-slice question, the provider question and the preset question are handled in `## Open decisions`. Source: `requirements.md`.
- Repo state: `edu/solar-year/` is empty. No code in the repo does solar, astronomy, i18n or service-worker work. Searches: `rg -l -i "sunrise|suncalc|astronomy|ephemeris|service-worker|serviceWorker|i18n|intl-messageformat"` matched only this spec's docs and an unrelated ESP32 library, and the control term `poker` matched `pages.yml`, so the pattern works.
- No `AGENTS.md` or `CLAUDE.md` in the repo; the global instructions apply (conventional commits). Source: discovery block in `qa-log.md` (instruction files).
- `.github/workflows/pages.yml` copies each folder in `SITES` unchanged into `_site/<folder>` and runs on push to `master`. Source: D4.
- Existing Svelte apps in `svelte/*` use SvelteKit 1 and Svelte 3 and are not a pattern. Source: D5.
- Toolchain on 2026-12-17, from `npm view` and the installed `package.json`: `@sveltejs/kit` 3.5.3 (peers: `svelte ^5.57.1`, `vite ^8.0.12`, `@sveltejs/vite-plugin-svelte ^7.0.0`, `typescript ^6.0.0 || ^7.1.0`), `svelte` 5.61.1, `vite` 8.4.4, `@sveltejs/adapter-static` 4.0.1, `vitest` 5.1.2, `@playwright/test` 1.66.0, `@axe-core/playwright` 4.14.1, `intl-messageformat` 12.2.1, `idb` 8.0.4, `astronomy-engine` 2.1.19 (MIT, 116 KB minified). Local Node is 26.15.0.
- `astronomy-engine` facts read from its `astronomy.d.ts`: `SearchRiseSet` uses a fixed 34 arcminute refraction plus the Sun's upper limb; `SearchAltitude` "will not work reliably for altitudes at or near the body's maximum or minimum altitudes"; UT1 and UTC are treated as equal. A probe in Node ran the library's own searches for a 37-day grid in 11 ms; that is not the design's workload (a 10-minute sampling solver), which `perf.mjs` measures in M0.
- GitHub Pages sets no response headers, so the CSP and referrer policy use `<meta>` tags (they cannot carry `frame-ancestors`). Source: D6.
- Package rule: the presentation layer performs no independent solar-event calculation. Source: `03-architecture.md`.

## Architecture

```mermaid
flowchart LR
  UI["Svelte views (SVG + tables)"] --> ACT["actions.ts (validated)"]
  ACT --> ST["scenario store + URL fragment"]
  ST --> CO["coordinator (revisions)"]
  CO --> WK["solver.worker.ts"]
  WK --> SV["events.ts, rows.ts, noon.ts, analemma.ts"]
  SV --> PR["provider/earth.ts (astronomy-engine)"]
  SV --> CK["clock/civil.ts (Intl)"]
  CO --> UI
  ST <--> PF["preferences (localStorage) + progress (IndexedDB)"]
  SW["service-worker.ts"] --> PC["precache of build"]
```

Parts and dependencies (acyclic): `provider` has no internal dependency. `model` (geometry, events, rows, noon, analemma, shadow) depends on `provider` and `clock`. `worker` depends on `model`. `scenario` depends on `model` types only. `content` (messages, lessons, sources) depends on nothing. `ui` depends on `scenario`, `worker`, `content`. `service-worker.ts` depends on nothing in `src/lib`.

Decisions (each with context, decision, consequences, alternatives rejected):

- ADR-1 Provider boundary. Context: `SearchAltitude` is unreliable near extrema, and REQ-004 needs touches and close pairs. Decision: the provider returns only `{raHours, decDeg, distanceAu}` of the apparent Sun and Greenwich apparent sidereal time; our code derives altitude, hour angle, transit and roots. Consequences: one solver for later bodies (REQ-001 extensibility constraint); more code than calling the library's searches. Rejected: using `SearchRiseSet`/`SearchAltitude` in production (see Alternatives).
- ADR-2 No locale in the URL path. Context: language switching must keep route and state, and shared links carry a language only when chosen. Decision: one set of routes; language is a preference, optionally `lang=` in the fragment. Consequences: one prerendered tree and one cache. Rejected: locale path prefixes (a `cs` and an `en` route tree).
- ADR-3 Prerendered client app. Decision: `prerender = true` for the five routes. The prerendered HTML is a neutral shell (title, skeleton and a `noscript` note in both languages); all content renders after mount in the language from `localStorage` or the fragment, and computation runs in the worker. A small external script `static/boot.js` (so `script-src 'self'` needs no extra hash) runs before first paint and sets the `lang` attribute of `html` from prefs or the fragment, defaulting to Czech. Consequence: no server code; direct refresh works because each route is a file; no flash of the wrong language, because no wrong-language text is prerendered.
- ADR-4 Two storage tiers. Decision: preferences in one `localStorage` key (needed synchronously for the first paint language); lesson progress in IndexedDB through `idb` with one transaction per write. Consequence: M2 field logs reuse the IndexedDB database.

## Module placement

All paths are under `edu/solar-year/` unless they begin with `.github/`.

| Path | New or edit | Task | Holds |
|---|---|---|---|
| `package.json`, `.node-version`, `.gitignore`, `svelte.config.js`, `vite.config.ts`, `tsconfig.json`, `playwright.config.ts` | new | M0 | toolchain, `paths.base` from `BASE_PATH`, `kit.csp`, scripts |
| `src/app.html`, `src/app.css`, `static/boot.js`, `src/lib/design/tokens.css`, `src/lib/version.ts` | new | M0 | referrer meta, pre-paint `lang` script, tokens from the package `design/tokens.css`, generated model and data versions |
| `src/lib/provider/earth.ts` | new | M0 | `SunProvider` over `astronomy-engine` |
| `src/lib/model/geometry.ts` | new | M0 | altitude, azimuth, hour angle, shadow |
| `src/lib/model/events.ts` | new | M0 | adaptive root and extremum solver, topology |
| `src/lib/model/rows.ts` | new | M0 | `DayRow` builder, light bands, elapsed daylight, deltas |
| `src/lib/model/noon.ts` | new | M1 | transit, max altitude, equation of time, annual curve |
| `src/lib/model/seasons.ts` | new | M0 | equinox and solstice instants (REQ-002.3 gate) |
| `src/lib/model/teaching.ts` | new | M1 | circular/zero-tilt Earth variants |
| `src/lib/model/analemma.ts` | new | M1 | fixed mean-time sampling, sky projection |
| `src/lib/model/coverage.ts`, `src/lib/data/earth.json`, `horizon.json`, `sites.json` | new | M0 | body, horizon and preset data |
| `src/lib/clock/civil.ts`, `format.ts` | new | M0 | zone offsets, gap/fold, display formats |
| `src/lib/scenario/types.ts`, `store.svelte.ts`, `url.ts`, `actions.ts` | new | M0 | state, validation, fragment codec |
| `src/lib/worker/protocol.ts`, `solver.worker.ts`, `coordinator.ts`, `inline.ts` | new | M0 | revisioned requests, worker, main-thread fallback |
| `src/lib/content/i18n.ts`, `messages/cs.json`, `messages/en.json`, `lessons/st-lucy.json`, `sources.json` | new | M1 | strings, lesson, citations |
| `src/lib/storage/prefs.ts`, `progress.ts`, `export.ts` | new | M1 | preferences, lesson completion, reset and export |
| `src/lib/ui/*.svelte` (ScenarioBar, DayRows, DeltaPlot, EventTable, NoonPanel, SundialView, AnalemmaView, SiteComparison, HowWeKnow, LangSwitch, OfflineStatus, UnavailablePage) | new | M1 | views |
| `src/routes/+layout.svelte`, `+page.svelte`, `calendar/+page.svelte`, `light-time/+page.svelte`, `world-lab/+page.svelte`, `fieldwork/+page.svelte` | new | M0 shell, M1 content | routes |
| `src/service-worker.ts`, `static/manifest.webmanifest`, `static/icons/*` | new | M1 | precache, status, update flow |
| `scripts/check-content.ts`, `scripts/check-size.mjs`, `scripts/perf.mjs` | new | M0 | locale parity, 15 MiB gate, p95 runs |
| `scripts/fixtures/*` and `tests/fixtures/*.json` | new | M0 | generators (network, run once) and committed fixtures |
| `tests/unit/*.test.ts`, `tests/e2e/*.spec.ts` | new | M0, M1 | tests |
| `.github/workflows/pages.yml` | edit | M0 | build solar-year, copy to `_site/solar-year`, keep `poker` copy |
| `.github/workflows/solar-year-ci.yml` | new | M0 | unit, e2e, axe, size, perf on PR and push |

## Components and interfaces

Units: degrees at the API edge, radians inside `geometry.ts`. Instants are UTC epoch milliseconds (`number`).

```ts
// provider/earth.ts  (REQ-002, extensibility constraint)
export interface SunProvider {
  readonly id: string;                    // 'astronomy-engine@2.1.19'
  readonly coverage: { fromMs: number; toMs: number }; // 2000-01-01Z .. 2051-01-01Z
  sun(tMs: number): { raHours: number; decDeg: number; distanceAu: number }; // geocentric, apparent, of date
  eclipticLongitudeDeg(tMs: number): number;  // apparent solar longitude of date, continuous input, [0,360)
  gastHours(tMs: number): number;         // Greenwich apparent sidereal time, [0,24)
}
export function createEarthProvider(): SunProvider;
// Library route: sun() = EquatorFromVector(RotateVector(Rotation_EQJ_EQD(t), GeoVector(Sun, t, true))): GeoVector is J2000 (EQJ), and
// Rotation_EQJ_EQD applies precession and nutation to reach the true equator of date; aberration is on. An M0 fixture compares this RA/Dec
// with Horizons apparent-of-date before anything builds on it (REQ-016.5).
// SunPosition(t).elon for eclipticLongitudeDeg(); SiderealTime(t) for gastHours(). No Observer is passed, so no topocentric parallax
// (at most 0.0024 degrees for the Sun; geocentric approximation stated in "How we know").

// model/geometry.ts  (REQ-002, REQ-006)
export interface ObserverPoint { latitudeDeg: number; longitudeEastDeg: number; poleMeridianEastDeg?: number }
export function sunAltAz(p: SunProvider, o: ObserverPoint, tMs: number):
  { altitudeDeg: number; azimuthDeg: number | null; hourAngleHours: number; declinationDeg: number };
export function shadow(altitudeDeg: number, azimuthDeg: number | null, gnomonM: number):
  { status: 'ok'; lengthM: number; bearingDeg: number } | { status: 'unavailable'; reason: 'zenith' | 'below-horizon' | 'night' };
// altitude = asin(clamp(sinφ·sinδ + cosφ·cosδ·cosH, -1, 1)); azimuth = atan2(east, north) clockwise from north, null at zenith/nadir.

// model/events.ts  (REQ-002, REQ-004)
export type ThresholdId = 'rise-set' | 'center-geometric' | 'civil' | 'nautical' | 'astronomical';
export const THRESHOLDS: Record<ThresholdId, number>; // -0.8333, 0, -6, -12, -18 (degrees, geometric center)
export type EventCategory = 'crossing' | 'touch' | 'upper-transit' | 'lower-transit' | 'max-altitude' | 'min-altitude';
export interface SolarEvent {
  id: string;                              // `${threshold|category}:${instantUtcMs}`
  category: EventCategory; threshold?: ThresholdId;
  instantUtcMs: number; uncertaintyMs?: number; altitudeResidualDeg?: number;   // residual = alt(event) - threshold, set for grazing and touch
  direction: 'ascending' | 'descending' | 'stationary' | 'undetermined';
  order: number; quality: 'ok' | 'grazing';
}
export function findRoot(f: (tMs: number) => number, startMs: number, endMs: number, sampleMs: number, rootTolMs: number): number[];
// Generic bracket (sign change between neighbouring samples) plus Brent refinement; used by solveEvents (f = alt - threshold) and seasons.ts.
export function solveEvents(alt: (tMs: number) => number, startMs: number, endMs: number,
  thresholds: ThresholdId[], opts?: { sampleMs?: number; rootTolMs?: number }): { events: SolarEvent[]; topology: string };
// sampleMs default 600_000; rootTolMs default 100.
// Rules. (1) Sample alt at every sampleMs over [start - sampleMs, end + sampleMs) (padded, so a tangency at a row edge is found, then filtered
// to the half-open row [start, end)). (2) A sign change of alt-thr between neighbours brackets one root, refined by Brent to rootTolMs.
// (3) A slope sign change over three neighbours brackets an extremum, refined by golden-section on the two-span window; if sign(alt(ext)-thr)
// differs from both neighbours' sign, the two spans each hold one root (a pair narrower than sampleMs is found this way).
// (4) |alt(ext)-thr| < TOUCH_DEG = 0.005 deg (about the 0.9 s UT1=UTC error at the Sun's maximum apparent rate, rounded up) is a 'touch', not a pair.
// (5) quality = 'grazing' when |d alt/dt| at the root < 0.05 deg per minute; uncertaintyMs = modelErrorDeg / |d alt/dt|, only for grazing and touch; altitudeResidualDeg is set for the same events (REQ-002.5).
// modelErrorDeg starts at 0.05 (a guess: UT1=UTC 0.005 plus the fixed 34 arcminute refraction and semidiameter spread) and is replaced in M0 by the 99th
// percentile of the measured altitude residuals of the fixture set, stored in `horizon.json`. A test asserts that the interval covers the reference.
// (6) Topology string = ordered list of `${threshold}:${direction}` and is asserted before times are compared.

// model/rows.ts  (REQ-003, REQ-004)
export type Band = 'daylight' | 'civil' | 'nautical' | 'astronomical' | 'night';
export interface RowInterval { band: Band; startMs: number; endMs: number }
export type RowStatus = 'ok' | 'continuous-light' | 'continuous-dark' | 'touch' | 'transition-outside-row' | 'polar-meridian-ambiguous' | 'unavailable' | 'skipped-date' | 'out-of-coverage';
export interface DayRow {
  label: string; startMs: number; endMs: number; elapsedS: number;       // endMs exclusive
  intervals: RowInterval[]; eventIds: string[]; events: SolarEvent[];
  daylightS: number; deltaDaylightS: number | null;                       // vs previous row
  status: RowStatus; reason?: string; utcOffsetsMin: number[];
}
// RowClock is declared in clock/civil.ts beside Clock: Extract<Clock, { kind: 'civil' | 'fixed-offset' | 'earth-utc' }>; row boundaries need a calendar-day rule.
export function buildRows(p: SunProvider, o: ObserverPoint, clock: RowClock, fromDate: string, days: number): DayRow[];
// Day boundaries come from dayBoundaries(): civil = successive local midnights; fixed-offset and earth-utc = midnights of that offset.
// If a local midnight falls in a gap, the row starts at the first valid instant after it; in a fold it starts at the first occurrence.
// Carry-in: the first interval's band is classified from alt at startMs and is part of intervals[0]; no separate field.
// local-mean-solar and apparent-solar clocks are display clocks for a selected instant (noon.ts), not row clocks.

// model/noon.ts  (REQ-006)
export function solarNoon(p: SunProvider, o: ObserverPoint, dayStartMs: number):
  { transitMs: number | null; maxAltitudeMs: number | null; maxAltitudeDeg: number | null; equationOfTimeMin: number };
export function equationOfTimeMin(p: SunProvider, tMs: number): number;
// E = apparent solar time - local mean solar time (positive when the Sun is ahead). Apparent solar time = gast - alpha + 12 h + longitude/15;
// mean solar time = UT + longitude/15 (UT ~ UTC, the provider's stated approximation). So E = wrap to [-12, 12) hours of
// (gastHours(t) - alphaHours(t) + 12 - utHours(t)), times 60, in minutes. No mean-longitude, aberration or nutation constants appear in noon.ts.
// Each teaching variant supplies its own gastHours = L0/15 + utHours - 12 (L0 = its mean longitude), so circular + zero tilt gives E = 0 exactly.
// The real E is checked against the USNO equation of time table in M0.
// model/seasons.ts  (REQ-002.3, REQ-007)
export function seasonInstants(p: SunProvider, year: number): { marchEquinoxMs: number; juneSolsticeMs: number; septemberEquinoxMs: number; decemberSolsticeMs: number };
// Roots of wrap180(eclipticLongitudeDeg(t) - target) for target = 0, 90, 180, 270, through findRoot (events.ts) with sampleMs = 86_400_000;
// the wrapped signed difference has no jump at the 0/360 seam. Tested against astronomy-engine Seasons() and the USNO table, gate 5 minutes.
export function annualNoonCurve(p: SunProvider, o: ObserverPoint, clock: Clock, year: number): { dateIso: string; clockMinutes: number | null }[];

// model/teaching.ts  (REQ-007)
export type EarthVariant = 'real' | 'circular' | 'zero-tilt' | 'circular-zero-tilt';
export function teachingProvider(v: EarthVariant): SunProvider;  // Kepler e=0.016709 or 0; obliquity 23.4393° or 0
// Every variant takes mean longitude L0 = 280.46646 + 36000.76983*T + 0.0003032*T^2 (Meeus ch. 25, T in Julian centuries from J2000) as its mean sun,
// and returns gastHours = L0/15 + utHours - 12, so circular + zero tilt gives E = 0 to rounding (REQ-007.3).
// 'real' returns createEarthProvider(); the other three are labeled teaching models, never "real".
// model/analemma.ts
export function analemmaSamples(p: SunProvider, o: ObserverPoint, year: number, meanSolarHour: number):
  { dateIso: string; instantUtcMs: number; declinationDeg: number; equationOfTimeMin: number; altitudeDeg: number; azimuthDeg: number | null; visible: boolean }[];
// Sampling rule: instant = Date.UTC(year, month, day) + (meanSolarHour - longitudeEastDeg/15) * 3_600_000, using the UTC date of the plotted day label
// even when the sum falls before 00:00 or after 24:00 UTC (for example Melbourne). No DST or civil zone is involved (REQ-007.1).

// clock/civil.ts  (REQ-005)
export type Clock =
  | { kind: 'civil'; zoneId: string } | { kind: 'fixed-offset'; offsetMinutes: number }
  | { kind: 'local-mean-solar' } | { kind: 'apparent-solar' } | { kind: 'earth-utc' };
export function offsetMinutes(zoneId: string, tMs: number): number;   // via Intl timeZoneName 'longOffset'
export function resolveLocal(zoneId: string, y: number, mo: number, d: number, h: number, mi: number):
  { kind: 'ok'; instantMs: number } | { kind: 'gap'; nextValidMs: number } | { kind: 'fold'; firstMs: number; secondMs: number };
export function standardOffsetMinutes(zoneId: string, year: number): number;
export function dayBoundaries(clock: RowClock, fromDate: string, days: number): { label: string; startMs: number; endMs: number | null; skipped?: true }[];

// worker/protocol.ts  (REQ-001, REQ-015)
export type Req = { revision: number; group: 'snapshot' | 'rows' | 'annual' | 'analemma'; scenario: Scenario; range?: { fromDate: string; days: number }; rowClock?: RowClock };
// revision is the one store revision (step 2 of the flow); every request of one user change carries the same number.
export type Res = { revision: number; group: Req['group']; bundle: ResultBundle } | { revision: number; group: Req['group']; error: { code: string; message: string } };
// worker/coordinator.ts
export type SlotKey = `${Req['group']}:${'main' | 'compare-1' | 'compare-2' | 'compare-3'}`;   // three comparison sites (REQ-009.4) are separate slots
export interface Coordinator { request(slot: SlotKey, r: Req): void; onResult(cb: (slot: SlotKey, r: Res) => void): void; latestRevision(slot: SlotKey): number }
// A response with revision < latestRevision(slot) is dropped. A request not yet started for the same slot is replaced by the newest, so scrubbing
// keeps at most one running and one queued request per slot. The views of a route swap together: the store holds results per slot and shows a new
// revision only when every slot visible on that route has completed it; until then the prior figures stay with "Updating" (REQ-001.1).
// Without Worker, inline.ts runs the same functions in 4 ms chunks and rejects ranges over 120 days. A year-long rows request is split into 30-day
// chunks posted as partial results, and rows are memoized by (observer, row clock, date, variant) so Previous/Next and scrubbing reuse them.

// scenario/url.ts   (REQ-001.5, REQ-013.2)
export interface LinkVersions { providerId: string; modelVersion: string; dataVersion: string }  // the running build's values
export interface ViewState { fromDate: string; days: number; rowClock: RowClock; baselineDate?: string; magnifyK: number; panel: string; compare: Observer[] }  // up to 3 sites
export function encodeScenario(s: Scenario, view: ViewState, v: LinkVersions, lang?: 'cs' | 'en'): string;  // '#v1=' + base64url(JSON {scenario, view, versions, lang})
export function decodeScenario(fragment: string, current: LinkVersions):
  { scenario: Scenario; view: ViewState; lang?: 'cs' | 'en'; versionDiff: { field: keyof LinkVersions; link: string; current: string }[] }
  | { error: 'unsupported-version' | 'invalid' };
// LinkVersions values: providerId from createEarthProvider().id; MODEL_VERSION and DATA_VERSION from src/lib/version.ts, generated at build
// (MODEL_VERSION = package version plus git short hash of src/lib/model; DATA_VERSION = sha-256 prefix of the data JSON files).
// Personal fields and custom coordinates are included only when the learner confirms the share preview (REQ-013.2).
// scenario/actions.ts: ScenarioAction =
//   | { type: 'set-instant'; instantUtcMs: number } | { type: 'set-observer'; observer: Observer } | { type: 'set-clock'; clock: Clock }
//   | { type: 'set-window'; fromDate: string; days: number } | { type: 'set-baseline'; date: string } | { type: 'set-compare'; slot: 1 | 2 | 3; observer: Observer | null }
//   | { type: 'set-variant'; variant: EarthVariant } | { type: 'set-magnify'; k: number } | { type: 'open-panel'; panel: string };
// Each action validates its input and returns a new Scenario and ViewState; lesson steps list ScenarioActions, so "Test in the lab" is one action list.
// When versionDiff is non-empty the app shows the differences and the link's values before it opens the results (REQ-001.5). Pure helper;
// old-version links are covered by a decode test with a fixture link.

// storage/prefs.ts, storage/progress.ts   (REQ-013.5)
export interface Prefs { v: 1; lang: 'cs' | 'en'; clock24h: true; magnify: number }
export function loadPrefs(): Prefs; export function savePrefs(p: Prefs): void;       // key 'solar-year:prefs'
export function markLessonDone(lessonId: string, atMs: number): Promise<void>;       // IndexedDB 'solar-year' v1, store 'lessonProgress'
export function lessonDone(lessonId: string): Promise<number | null>;
export function resetPrefs(): void; export function resetProgress(): Promise<void>;   // each clears only its own scope (REQ-013.7)
export function exportProgress(): Promise<string>;   // JSON text, envelope {v:1, units, clock context, lessonProgress[]} (REQ-013.6); no import in this spec
// REQ-013.8: no import feature exists in this spec, so no payload is accepted; fragment decoding is the only untrusted input and is validated.

// service-worker.ts  (REQ-012)
// Precache = $service-worker build + files + prerendered paths (the five route HTML files) under the base path.
// Cache name `solar-year-${version}`; activate deletes only caches that start with `solar-year-` and differ from the current one, and only when
// `clients.matchAll()` shows no open page on the old version (otherwise the old cache stays until the next activation), so open old tabs keep their lazy chunks.
// The origin tbouska.github.io is shared with other sites, so nothing else is touched.
// Kill switch: a build with `KILL_SW=1` replaces the worker by one that clears `solar-year-` caches and unregisters itself (see Rollout).
// fetch: same-origin GET; the request path (fragment never reaches the worker) maps `<base>/calendar` and `<base>/calendar/` to the cached calendar HTML; unknown paths fall back to the start page.
// manifest.webmanifest uses relative start_url '.' and scope '.', since a static file cannot read BASE_PATH.
// page -> SW: {type:'GET_STATUS'} => {version:string; cached:number; total:number; ready:boolean; bytes:number}; {type:'SKIP_WAITING'}
```

Thresholds and tolerances copied from the requirements: Sun direction 0.10°; rise/set and twilight 2 min when the altitude rate is at least 0.05 degrees per minute; transit 1 min; equinox/solstice 5 min; synthetic roots 1 s. `rise-set` is -0.8333° geometric center (34 arcminute refraction plus 16 arcminute radius), applied once, never again to altitude.

## Data model

Shared state (M1 subset of the package contract; the types allow later bodies):

```ts
export type Observer = { kind: 'preset'; siteId: string }
  | { kind: 'custom'; bodyId: 'earth'; latitudeDeg: number; longitudeEastDeg: number; datumId: 'wgs84'; heightM: number; poleMeridianEastDeg?: number };
export type Physics = { kind: 'real'; bodyId: 'earth'; profileId: 'earth-2000-2050'; variant: EarthVariant };
export type CalendarView = { kind: 'proleptic-gregorian' };
export interface Scenario {
  schemaVersion: 1; instantUtcMs: number; observer: Observer; physics: Physics;
  clock: Clock; calendar: CalendarView; layerProfileId: 'earth-standard';
}
```

Presentation state (not in the scenario, carried in the link as `ViewState`): window (`fromDate`, `days`), row clock, baseline row, magnification `k` (default 10), active panel, up to three comparison observers. Locale goes in `Prefs` and, when chosen explicitly, in the link. The one-hour clock demo offset is session-only.

Clock rules. `Scenario.clock` is the display clock for the selected instant. The row clock (`ViewState.rowClock`) must be civil, fixed-offset or earth-utc; picking local-mean-solar or apparent-solar as display clock leaves it unchanged, and its default is the preset's `defaultClock`. A preset switch changes the clock only if the clock was still the previous preset's default. `standardOffsetMinutes(zoneId, year)` (clock/civil.ts) returns the smaller of the 1 January and 1 July offsets and serves the standard-offset basis of the annual noon curve (REQ-006.6). A custom observer is valid only with a civil clock whose zone is in `Intl.supportedValuesOf('timeZone')` or a fixed offset (REQ-008.4); otherwise the action returns an error and the scenario is unchanged. Rows outside coverage get status `out-of-coverage` and no intervals (REQ-002.8).

Entities and owners: `Scenario` and `Prefs` (scenario/storage); `SolarEvent`, `DayRow`, `ResultBundle` (model/worker); `BodyProfile`, `HorizonProfile`, `ObserverPreset` (data JSON, owner `model/coverage.ts`); `Lesson`, `Source`, `Claim` (content). `ResultBundle`: `{ inputRevision, scenarioFingerprint (sha-256 hex of canonical JSON), providerId, modelVersion, dataVersion, coverage:{fromMs,toMs}, provenance:string[], snapshot?, rows?, annual?, analemma? }`. `Source`: `{ id, title, author, edition, locator, url, license, accessed }`; `Claim`: `{ id, type: 'physical'|'historical', statementKey, evidenceIds, review: 'documented'|'plausible'|'unresolved', scope }`. Lesson `st-lucy.json`: `{ id, anchor:{month:12,day:13}, verse:{cs, review:'candidate'|'reviewed'}, senseEn:{text, review:'candidate'|'reviewed'}, steps:[{id, kind:'ask'|'observe'|'vary'|'explain'|'transfer'|'reflect', actions:[ScenarioAction]}], claimIds }`.

Preset data (decimal degrees, rounded to 0.01 degrees, approximate city centers, datum WGS84; to be verified in M0, see Open decisions):

| siteId | latitude | east longitude | zone or clock |
|---|---|---|---|
| `pribram` (default) | 49.69 | 14.01 | Europe/Prague |
| `praha` | 50.08 | 14.44 | Europe/Prague |
| `ostrava` | 49.82 | 18.26 | Europe/Prague |
| `cheb` | 50.08 | 12.37 | Europe/Prague |
| `greenwich` | 51.48 | 0.00 | Europe/London |
| `meridian-15e` | 49.69 | 15.00 | fixed +60 |
| `norway-tromso` | 69.65 | 18.96 | Europe/Oslo |
| `equator` | 0.00 | 15.00 | fixed +60 |
| `australia-melbourne` | -37.81 | 144.96 | Australia/Melbourne |
| `pole-north` | 90.00 | 0.00 (pole meridian) | fixed +0 |
| `pole-south` | -90.00 | 0.00 (pole meridian) | fixed +0 |

Coverage: `fromMs = Date.UTC(2000,0,1)`, `toMs = Date.UTC(2051,0,1)`; requests outside return `{status:'unavailable', reason:'out-of-coverage'}`. The `meridian-15e` latitude is Příbram's, as the package asks for a defined latitude.

## Data and control flow

1. A control (date input, slider, step button, plot marker, preset select) calls an action in `actions.ts`. The action validates and returns a new immutable `Scenario`.
2. `store.svelte.ts` stores it, bumps one `revision`, and writes the fragment with SvelteKit's `replaceState` and `pushState` from `$app/navigation` (not the native history calls, so the router stays consistent): `replaceState` while a slider moves, `pushState` on a committed change (REQ-001.6). The store listens to SvelteKit's `page` state changes and to `popstate`, re-decodes the fragment, and applies it, so Back restores the last committed selection.
3. Views read the store. Each view group (snapshot, rows, annual, analemma) calls `coordinator.request`. The coordinator posts `{revision, group, scenario, range}` to the worker and keeps `latestRevision(group)`.
4. The worker builds the provider and observer point, runs `solveEvents` and `buildRows`, and posts a `ResultBundle` with the same revision.
5. The coordinator drops a response whose revision is older than the group's latest, and stages a full group result before the view swaps. Until then the view keeps the last figure with "Updating" (REQ-001.2, .3).
6. Views format with `clock/format.ts` and `intl-messageformat`. They compute no event. Tables and SVG read the same bundle.
7. Lesson actions (`Test in the lab`) are scenario actions run through step 1, so the lesson opens the same controls.
8. On load, `decodeScenario(location.hash)` runs before the first request. A missing data version shows the version difference first (REQ-001.5).
9. The service worker is separate: on `install` it precaches `build`, `files` and `prerendered` routes; the page asks `GET_STATUS` and shows "Ready offline" only when `cached === total` and the worker controls the page.

## Error handling

| Condition | Required behavior |
|---|---|
| Instant outside 2000-2050 | `status: unavailable`, reason `out-of-coverage`, shown in place of the figure (REQ-002.8) |
| Typed local time in a DST gap | Offer the next valid time; no commit until chosen (REQ-005.4) |
| Typed local time in a fold | Show both offsets; no commit until chosen (REQ-005.5) |
| Worker missing, or crashes | Switch to `inline.ts`, limit ranges to 120 days, offer narrower tables (REQ-015.4) |
| Out-of-order worker response | Drop it (REQ-001.2) |
| No rise or set in a row | Row status names the case; no invented event (REQ-004.1, .2) |
| Shadow at zenith, horizon, night | `unavailable` with reason (REQ-006.4) |
| Fragment unreadable or version unsupported | Ignore it, load defaults, show a localized message |
| IndexedDB or `localStorage` write fails | Keep the activity in memory, show the export action (REQ-013.6) |
| Service worker install fails or quota exceeded | Keep the previous complete release; show "Prepare offline" with retry (REQ-012.4) |
| Locale string missing | Build fails (REQ-011.4) |
| Custom latitude outside [-90, 90], non-numeric input | Field error with a localized example; scenario unchanged |

## Security and privacy

Trust boundaries: the URL fragment, pasted or typed numbers, and (in later specs) imported JSON are untrusted. `decodeScenario` validates every field against the `Scenario` type and clamps nothing silently. Text renders as text; no `{@html}` anywhere (a lint check in CI greps for it). The CSP, set through `kit.csp` in hash mode: `default-src 'self'; script-src 'self'` plus build hashes; `style-src 'self' 'unsafe-inline'` (Svelte style attributes); `img-src 'self' data:`; `font-src 'self'`; `connect-src 'self'`; `worker-src 'self'`; `object-src 'none'`; `base-uri 'self'`; `form-action 'self'`. `app.html` also sets `<meta name="referrer" content="no-referrer">`. External citations are plain `<a rel="noreferrer noopener">` and open only on a click. No analytics, no remote fonts (fonts come from `@fontsource` packages bundled into the build), no geolocation, no permission API. Limit: a meta CSP cannot send `frame-ancestors` or reports.

## Testing strategy

Mix: many unit and fixture tests, fewer integration tests, a few end-to-end tests, one manual pass. No coverage target; coverage output is used to find untested solver branches.

- Fixtures (`tests/fixtures`, REQ-016): each holds the fields of REQ-016.1. Sources: USNO rise/set and twilight, USNO transit, JPL Horizons altitude/azimuth, one second independent oracle that reimplements root finding with high-resolution sampling. Generators in `scripts/fixtures` need network once; `npm test` never does.
- Unit, `geometry`: altitude/azimuth against Horizons within 0.10 degrees at held-out dates, avoiding azimuth near zenith (REQ-002.1); shadow cases at zenith, horizon, night (REQ-006.3, .4).
- Unit, `events`: synthetic analytic altitude functions (sinusoid with known roots) within 1 s (REQ-002.4); a same-sign bracket enclosing a root pair; a tangent (touch); equal topology before times (REQ-016.4); Earth crossings within 2 minutes when rate ≥ 0.05 degrees per minute, near-grazing cases check class and altitude residual (REQ-002.2, .5); transit within 1 minute (REQ-002.3); `seasons.ts` against `Seasons()` and the USNO table within 5 minutes for 2000 to 2050 (REQ-002.3).
- Unit, `rows`: St Lucy window 1 Dec to 6 Jan at Příbram for 2026. Match rule (REQ-003.9): every row's sunrise, sunset and daylight value is within the 2-minute gate of the USNO value for that day (the reference set holds all 37 days from the USNO API, whose ephemeris is independent of ours; Horizons gives a second set for a sample of days), and each of earliest sunset, shortest daylight and latest sunrise falls on a day whose reference value is within 2 minutes of the reference extremum, since near the solstice those values change by seconds per day; a spring and an autumn Prague row of 23 and 25 hours (REQ-003.5); poles, both polar circles, equator, Melbourne in December (REQ-004.5); rows crossing midnight and row boundaries (REQ-004.4); "no astronomical darkness" at Příbram in June (REQ-004.3).
- Unit, `civil`: Prague gap and fold in 2026 (29 March, 25 October), UTC rollover, a +05:45 offset, Pacific/Apia 30 December 2011 skipped day (REQ-005.4 to .6).
- Unit, `noon` and `teaching`: apparent solar clock reads 12:00 at transit; `E` equals zero within 1 s for the circular, zero-tilt model; formula check for six places (REQ-005.2, REQ-006.1, REQ-007.1 to .3).
- Unit, `url` and `coordinator`: round-trip; unsupported version; a link from an older model or data version returns a non-empty `versionDiff`; reverse-order responses; a newer queued request replaces an unstarted one in the same slot (REQ-001.2, .5).
- Integration (Vitest with `fake-indexeddb`): `progress.ts` migrations and transactional write failure (REQ-013.5, .6); `resetPrefs` and `resetProgress` each clear only their own scope, and `exportProgress` returns the envelope (REQ-013.6, .7).
- Content: `scripts/check-content.ts` fails on missing key, placeholder mismatch, or missing safety/lesson string (REQ-011.4); tests for ICU plurals and Czech decimal comma input (REQ-011.3, .5).
- E2E (Playwright against `vite preview` with the production `BASE_PATH`): direct refresh of every route in both languages (REQ-010.4, REQ-017.4); language switch keeps focus and state (REQ-011.2); the `lang` attribute of `html` is correct before the first paint and after mount for a stored English preference and for an English link, and no Czech text flashes (REQ-011.2); a lesson whose verse or sense translation is `candidate` shows a visible "candidate wording" label (REQ-009.6, REQ-011.6); keyboard-only run of Day rows; offline: prepare, go offline, then reload each of the five routes directly in both languages at the production base path, update failure keeps prior release, simulated quota failure, and an old `solar-year-` cache is removed while a foreign cache name survives (REQ-012, REQ-010.4); slider, commit, then Back restores the committed selection (REQ-001.6); a request log asserts same-origin only and no permission prompt (REQ-013.1).
- Accessibility: `@axe-core/playwright` on every route at 320 px width and 400% zoom emulation, forced colors, reduced motion (REQ-014.1 to .5); one manual VoiceOver/Safari pass recorded in `docs/dev/project-management/` per release (REQ-014.6).
- Performance (`scripts/perf.mjs`): Playwright with `Emulation.setCPUThrottlingRate` 4 and unthrottled, at least 30 runs of an instant preview and a 37-day grid, p95 below 150 ms and 1 s, results written with build ID and browser (REQ-015).
- Size: `scripts/check-size.mjs` gzips the precache set, including the prerendered route HTML, and fails above 15 MiB (REQ-012.6).
- Publish: the `pages.yml` build job fails before the deploy job when any step fails; verified by one deliberate failing run on a branch with `workflow_dispatch` (REQ-017.5). After each deploy a smoke step fetches the start page, the five routes and the service worker file from the published URL and fails the run on any non-200 answer (REQ-017.2).
- Latency (recorded, not a gate): `perf.mjs` also times a year-long rows request at 4x slowdown; the first M0 run sets the budget in the Q&A log and the design is revisited if it exceeds 3 seconds p95 (guess).

## Rollout and migration

Order: M0 (toolchain, fixtures, provider, geometry, solver, rows, civil clock, route shell, CI, Pages build) ends at a checkpoint where the fixture gates pass and direct refresh works on the published site. M1 then adds noon, analemma, views, content, storage and the service worker. The `pages.yml` change ships in M0 with the shell. It keeps the existing `poker` copy loop and adds: setup-node from `.node-version`, `npm ci`, `npm run build` with the environment variable `BASE_PATH` set to the Pages subpath of the solar-year site, then copy `edu/solar-year/build` to `_site/solar-year` and add a link on the index page. Toolchain is pinned: exact versions in `package.json` and a committed `package-lock.json`, installed with `npm ci`. Rollback: re-run the Pages workflow from the previous commit; the new build carries a new `version`, so browsers fetch a new worker and cache. If a faulty worker is already installed and a normal rollback does not replace it, publish a build with `KILL_SW=1`, whose worker clears `solar-year-` caches and unregisters itself; then publish the fixed build. No data migration: the first release creates `solar-year:prefs` v1 and IndexedDB `solar-year` v1. Later specs add stores through `onupgradeneeded` migrations.

## Risks and edge cases

- One probe case matched USNO. For Příbram (49.69 N, 14.01 E) on 13 December 2026 at UTC+1, the USNO rise/set API lists rise 07:53, upper transit 11:58, set 16:03 and end of civil twilight 16:41, and the probe gave 07:52:50, 11:58:06, 16:03:14 and 16:41:23. One case says nothing about the 2-minute gate across 2000-2050, shallow crossings and the poles. impact h, likelihood m; mitigation: the first M0 task runs the full fixture matrix before anything is built on the provider; fallback: switch the provider to an own series behind `SunProvider`.
- A year-long rows request (about 53 thousand altitude evaluations plus the annual curve and analemma) could make scrubbing queue for seconds on a 4x slower phone. impact m, likelihood m; mitigation: 30-day chunks with partial results, per-row memoization, one running and one queued request per slot, a latency measurement in M0; fallback: coarser sampling (20 minutes) for the yearly summary only.
- `astronomy-engine` treats UT1 as UTC, up to 0.9 s error. impact l, likelihood h; mitigation: the 1 s and 2 min gates absorb it; document it in "How we know"; fallback: add a pinned DUT1 table.
- Intl zone data varies by browser version, so civil offsets can differ from fixtures. impact m, likelihood l; mitigation: record the tzdata version seen in the fixture run, offer fixed-offset and UTC paths offline; fallback: bundle a small tz table for the preset zones.
- The service worker or `kit.csp` meta behaves differently under the Pages subpath base path. impact m, likelihood m; mitigation: all e2e runs use the production base path; fallback: relax the CSP hash mode to a fixed policy.
- SvelteKit 3 and Vite 8 are new to this repo and an API may differ from the 2.x docs. impact m, likelihood m; mitigation: build the shell and the Pages job first in M0; fallback: pin the last working minor.
- Edge cases covered: DST rows of 23 and 25 hours, a skipped date, midnight-crossing intervals, polar day and night, a touch, exact poles (own geometry, no singular library call), longitude 180 wrap, input in Czech decimal comma.
- Likely next changes: other bodies (limited by `SunProvider` and the `Physics` union only), the calendar explorer (limited by `CalendarView`), field logs (limited by the IndexedDB migration path).

## Requirement traceability

| Design element | Criteria |
|---|---|
| `scenario/*`, `coordinator.ts`, fragment codec | REQ-001.1, REQ-001.2, REQ-001.3, REQ-001.4, REQ-001.5, REQ-001.6 |
| `provider/earth.ts`, `geometry.ts`, `events.ts`, `seasons.ts`, `coverage.ts`, `horizon.json` | REQ-002.1, REQ-002.2, REQ-002.3, REQ-002.4, REQ-002.5, REQ-002.6, REQ-002.7, REQ-002.8 |
| `rows.ts`, `DayRows`, `DeltaPlot`, `EventTable` | REQ-003.1, REQ-003.2, REQ-003.3, REQ-003.4, REQ-003.5, REQ-003.6, REQ-003.7, REQ-003.8, REQ-003.9 |
| `events.ts` topology and `RowStatus` | REQ-004.1, REQ-004.2, REQ-004.3, REQ-004.4, REQ-004.5 |
| `clock/civil.ts`, `format.ts`, `ScenarioBar`, `noon.ts` | REQ-005.1, REQ-005.2, REQ-005.3, REQ-005.4, REQ-005.5, REQ-005.6, REQ-005.7 |
| `noon.ts`, `geometry.ts` shadow, `NoonPanel`, `SundialView` | REQ-006.1, REQ-006.2, REQ-006.3, REQ-006.4, REQ-006.5, REQ-006.6 |
| `teaching.ts`, `analemma.ts`, `AnalemmaView` | REQ-007.1, REQ-007.2, REQ-007.3, REQ-007.4, REQ-007.5 |
| `sites.json`, `SiteComparison`, `actions.ts` | REQ-008.1, REQ-008.2, REQ-008.3, REQ-008.4 |
| `lessons/st-lucy.json`, `sources.json`, `calendar/+page.svelte`, `progress.ts` | REQ-009.1, REQ-009.2, REQ-009.3, REQ-009.4, REQ-009.5, REQ-009.6, REQ-009.7, REQ-009.8 |
| Routes, `UnavailablePage`, `ScenarioBar` | REQ-010.1, REQ-010.2, REQ-010.3, REQ-010.4, REQ-010.5 |
| `i18n.ts`, messages, `check-content.ts`, `LangSwitch` | REQ-011.1, REQ-011.2, REQ-011.3, REQ-011.4, REQ-011.5, REQ-011.6, REQ-011.7 |
| `service-worker.ts`, `OfflineStatus`, `check-size.mjs` | REQ-012.1, REQ-012.2, REQ-012.3, REQ-012.4, REQ-012.5, REQ-012.6 |
| CSP and referrer meta, `prefs.ts`, `progress.ts`, `export.ts`, `url.ts` | REQ-013.1, REQ-013.2, REQ-013.3, REQ-013.4, REQ-013.5, REQ-013.6, REQ-013.7, REQ-013.8 |
| design tokens, semantic tables, axe and keyboard tests | REQ-014.1, REQ-014.2, REQ-014.3, REQ-014.4, REQ-014.5, REQ-014.6 |
| worker, `inline.ts`, `perf.mjs` | REQ-015.1, REQ-015.2, REQ-015.3, REQ-015.4 |
| `scripts/fixtures`, `tests/fixtures`, M0 provider record | REQ-016.1, REQ-016.2, REQ-016.3, REQ-016.4, REQ-016.5, REQ-016.6 |
| `svelte.config.js`, `pages.yml`, CI | REQ-017.1, REQ-017.2, REQ-017.3, REQ-017.4, REQ-017.5 |
| `HowWeKnow` | REQ-018.1, REQ-018.2 |

## Alternatives considered

1. **Earth engine.** Chosen: `astronomy-engine` as position-only provider (Q9). Rejected: an own Meeus-style series (more code and more to prove; kept as the fallback behind `SunProvider`); `suncalc` (minute-level error, no general altitude search); production use of the library's `SearchRiseSet` and `SearchAltitude` (the second is documented as unreliable near extrema, which REQ-004 needs; both stay in tests as cross-checks). The smallest diff is the library call; it is rejected only because of the extrema limit.
2. **App shell.** Chosen: SvelteKit with `adapter-static` and prerendered routes (the package's proposal; direct refresh needs one file per route). Rejected: plain Vite and Svelte with hash routing (smaller, but routes live in the fragment that REQ-013.2 reserves for scenario state); vanilla JavaScript like `poker/` (no build, but i18n, worker and service worker would be hand-built).
3. **Offline.** Chosen: SvelteKit's own `service-worker.ts` with a version-named cache and a status message (about 80 lines). Rejected: Workbox (a dependency for what the build manifest already gives).
4. **Charts.** Chosen: hand-written SVG components with a 20-line linear scale helper, plus semantic tables. Rejected: `d3` (modules add size for a few strips) and charting libraries (poor control of the per-row strips and keyboard model).
5. **Storage.** Chosen: `localStorage` for one prefs key and IndexedDB with `idb` for progress. Rejected: `localStorage` only (no transactions, no path to field logs); IndexedDB only (preferences would load asynchronously, so the first paint could use the wrong language).
6. **Time zones.** Chosen: `Intl.DateTimeFormat` with `timeZoneName: 'longOffset'`, no dependency. Rejected: `luxon`, `date-fns-tz` or the `Temporal` polyfill (a dependency for zones that the browser already knows; see the tzdata risk).
7. **Property tests.** Chosen: Vitest with a seeded loop. Rejected: `fast-check` (not needed for the few invariants).

## Reuse inventory

- `astronomy-engine` 2.1.19: `GeoVector`, `Rotation_EQJ_EQD`, `RotateVector`, `EquatorFromVector`, `SunPosition` and `SiderealTime` in `provider/earth.ts`; `SearchRiseSet`, `SearchAltitude`, `SearchHourAngle` and `Seasons` in tests only, as cross-checks. Production season instants come from `model/seasons.ts`.
- `@sveltejs/adapter-static`, SvelteKit `kit.csp`, `$service-worker` (`build`, `files`, `prerendered`, `version`): shell, CSP, precache.
- `intl-messageformat` (ICU plural and select), `idb`, `@fontsource` packages for Source Sans 3 and Baskervville (OFL).
- Package files copied or ported: `design/tokens.css` and `design-tokens.json` into `src/lib/design/`, the Czech and English term table of `05-content-i18n.md`, the observer preset list of `02-ux-flows.md`.
- `.github/workflows/pages.yml`: kept, extended with the solar-year build.
- Nothing in `svelte/*`, `poker/` or `python/` is reused (searches above).

## Open decisions

- Preset coordinates are rounded from memory to 0.01 degrees and have no named source yet. Options: GeoNames, or Wikipedia city centers. Decision rule: M0 verifies each against one named gazetteer and records the source in `sites.json`; any difference above 0.05 degrees is corrected. Accepts the preset question of the requirements once done.
- The 4x CPU slowdown (A6) stays a guess until the first `perf.mjs` run on a CI runner shows what 4x means there. Options: keep 4x, or calibrate to a measured baseline.
- Who reviews the Czech wording and the English sense translation (A7). Options: you alone, or an outside Czech reader. Needed before the St Lucy lesson is published, not before build.
- Whether M0's checkpoint also requires the first Pages deploy, or only a green build. Options: deploy required (proves the base path early), or green build only. Recommended: deploy required.
