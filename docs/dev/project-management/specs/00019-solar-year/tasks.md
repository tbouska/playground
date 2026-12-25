# Tasks: Solar Year Earth pilot (M0+M1)

All paths are relative to `edu/solar-year/` unless they begin with `.github/` or `docs/`. Tests run with `npx vitest run <file>` from `edu/solar-year/`. T-001 to T-020 are milestone M0 and end at the checkpoint T-020; T-021 onward are M1.

- [x] T-001 Scaffold the SvelteKit toolchain with pinned versions
  - Outcome: `npm ci` and `npm run build` exit 0 and `npm run check` reports 0 errors; `build/index.html` holds the CSP meta and `no-referrer` (case-insensitive match count 2). Deviation: SvelteKit 3.5.3 rejects `svelte.config.js` and takes flat options in the `sveltekit()` call in `vite.config.ts`, so no `svelte.config.js` exists; the contract values are unchanged. Fonts import only latin and latin-ext subsets. `+layout.svelte`, `+layout.ts` and `+page.svelte` exist as minimal stubs so the build runs; T-002 extends them.
  - Requirements: REQ-013, REQ-017
  - Depends on: none
  - Location: `package.json`, `package-lock.json`, `.node-version`, `.gitignore`, `svelte.config.js`, `vite.config.ts`, `tsconfig.json`, `src/app.html`, `src/app.css`, `src/lib/design/tokens.css`
  - Reuse: package files `design/tokens.css` and `design/design-tokens.json` from `docs/dev/project-management/intake/processed/00019-solar-year/solar-year-documentation/design/` (copy `tokens.css`)
  - Contract: toolchain versions on 2026-12-17: `@sveltejs/kit` 3.5.3, `svelte` 5.61.1, `vite` 8.4.4, `@sveltejs/adapter-static` 4.0.1, `vitest` 5.1.2, `@playwright/test` 1.66.0, `@axe-core/playwright` 4.14.1, `intl-messageformat` 12.2.1, `idb` 8.0.4, `astronomy-engine` 2.1.19; peers of kit 3.5.3: `svelte ^5.57.1`, `vite ^8.0.12`, `@sveltejs/vite-plugin-svelte ^7.0.0`, `typescript ^6.0.0 || ^7.1.0`. Node 26. CSP through `kit.csp` in hash mode: `default-src 'self'; script-src 'self'` plus build hashes; `style-src 'self' 'unsafe-inline'`; `img-src 'self' data:`; `font-src 'self'`; `connect-src 'self'`; `worker-src 'self'`; `object-src 'none'`; `base-uri 'self'`; `form-action 'self'`. `app.html` sets `<meta name="referrer" content="no-referrer">`. Fonts bundled from `@fontsource` packages (Source Sans 3, Baskervville), no remote font.
  - Details: `package.json` uses exact versions and scripts `dev`, `build`, `preview`, `check`, `test`. `svelte.config.js` uses `adapter-static`, `paths.base` from the environment variable `BASE_PATH` (empty by default), and `prerender` entries for the five routes. `.node-version` holds `26`. `.gitignore` lists `.svelte-kit/`. No application code yet.
  - Acceptance criteria: REQ-013 criterion 4; REQ-017 criteria 1, 4
  - Verify: `npm ci && npm run build` in `edu/solar-year/` exits 0, and `rg -c "Content-Security-Policy|no-referrer" build/index.html` reports both strings

- [x] T-002 Add the route shells and the pre-paint language script
  - Outcome: `npm run build` writes `build/index.html`, `calendar.html`, `light-time.html`, `world-lab.html`, `fieldwork.html` and `boot.js`; each page loads `boot.js` and starts as `lang="cs"`. The layout renders a neutral shell (title, empty main, bilingual `noscript`) until mount. The runtime language check is T-023's e2e test.
  - Requirements: REQ-010, REQ-011
  - Depends on: T-001
  - Location: `src/routes/+layout.svelte`, `src/routes/+layout.ts`, `src/routes/+page.svelte`, `src/routes/calendar/+page.svelte`, `src/routes/light-time/+page.svelte`, `src/routes/world-lab/+page.svelte`, `src/routes/fieldwork/+page.svelte`, `static/boot.js`
  - Contract: ADR-3 prerendered client app: `prerender = true` for the five routes. The prerendered HTML is a neutral shell (title, skeleton and a `noscript` note in both languages); all content renders after mount. `static/boot.js` is a small external script that runs before first paint and sets the `lang` attribute of `html` from prefs or the fragment, defaulting to Czech.
  - Details: each route renders an empty skeleton in M0; `boot.js` reads the `solar-year:prefs` key and the `lang=` value of the fragment. No locale prefix in any path.
  - Acceptance criteria: REQ-010 criteria 1, 4
  - Verify: `npm run build` produces `build/index.html`, `build/calendar.html`, `build/light-time.html`, `build/world-lab.html`, `build/fieldwork.html` (file check with `rg --files build -g '*.html'`)

- [x] T-003 Configure the test harness
  - Outcome: `vitest run tests/unit/smoke.test.ts` passes (1 test, exact-pin check); `playwright test tests/e2e/smoke.spec.ts` passes (1 test) against a build made with `BASE_PATH=/playground/solar-year`. Chromium 160 installed through `playwright install chromium`.
  - Requirements: REQ-016
  - Depends on: T-001
  - Location: `vitest.config.ts`, `playwright.config.ts`, `tests/unit/smoke.test.ts`, `tests/e2e/smoke.spec.ts`
  - Details: Vitest runs `tests/unit/**/*.test.ts` without network; Playwright runs `tests/e2e/**/*.spec.ts` against `vite preview` with `BASE_PATH` set to the Pages subpath of the solar-year site. The smoke tests assert the start page loads.
  - Acceptance criteria: REQ-016 criterion 2
  - Verify: `npx vitest run tests/unit/smoke.test.ts` and `npx playwright test tests/e2e/smoke.spec.ts` pass

- [x] T-004 Add the solar-year CI workflow
  - Outcome: run 51183375087 on commit 1fbd41b is green in 43 s: check, test, build, playwright install and playwright test all pass. Uses `actions/setup-node@v7` (latest release v7.2.0 on 2026-12-22).
  - Requirements: REQ-017
  - Depends on: T-003
  - Location: `.github/workflows/solar-year-ci.yml`
  - Details: on pull request and on push to `master` for paths under `edu/solar-year/**`: `actions/setup-node` with `node-version-file: edu/solar-year/.node-version`, `npm ci`, `npm run check`, unit tests, `npm run build`, Playwright install and e2e. Later tasks add their own steps (content check, size, axe, perf).
  - Acceptance criteria: REQ-017 criterion 5
  - Verify: YAML parses (`python3 -I -c "import yaml,sys; yaml.safe_load(open('.github/workflows/solar-year-ci.yml'))"` run from the repository root) and the first CI run on the branch is green

- [x] T-005 Extend the Pages workflow to build and publish solar-year
  - Outcome: Pages run 51183374862 on commit 1fbd41b is green (build 16 s, deploy 10 s, smoke step passes); direct requests return 200 for `solar-year/`, `calendar`, `light-time`, `world-lab`, `fieldwork` and `poker/`. The "Assemble site" commands, run in a scratch copy, gave `_site/poker/index.html`, `_site/solar-year/index.html`, `_site/solar-year/calendar.html` and an index linking both (exit 0). The smoke step covers `poker/`, `solar-year/` and the four routes; the service worker file joins it in T-037, because it does not exist before. The green deploy run is still to observe (checked at the T-020 push).
  - Requirements: REQ-017
  - Depends on: T-004
  - Location: `.github/workflows/pages.yml`
  - Reuse: the existing `SITES` copy loop and the generated index page
  - Premise: `.github/workflows/pages.yml` has `SITES: poker` in `env`, and `rg -c "SITES: poker" .github/workflows/pages.yml` prints 1
  - Contract: the `pages.yml` change keeps the existing `poker` copy loop and adds: setup-node from `.node-version`, `npm ci`, `npm run build` with the environment variable `BASE_PATH` set to the Pages subpath of the solar-year site, then copy `edu/solar-year/build` to `_site/solar-year` and add a link on the index page.
  - Details: add a post-deploy smoke step that fetches the start page, the five routes and the service worker file from the published URL and fails the run on any non-200 answer. The build job fails before the deploy job when any step fails.
  - Risk: shared workflow change; the `poker` site shares the deployment. Design mitigation: keep the copy loop unchanged and add the build as separate steps; fallback: revert the workflow.
  - Acceptance criteria: REQ-017 criteria 2, 3, 5
  - Verify: run the "Assemble site" and build commands locally into a scratch directory and check `_site/poker/index.html` and `_site/solar-year/index.html` exist (file check); after merge, the workflow run is green and the smoke step passes

- [x] T-006 Define the fixture format and generate the USNO rise, set, twilight and transit fixtures
  - Outcome: `usno-events.json` holds 160 cases (8 observers x 20 UTC dates, API 4.0.1, minute resolution, times in UTC); `vitest run tests/unit/fixtures-schema.test.ts` passes 5 tests with no network, including a tampered-checksum and a missing-header rejection. USNO gives civil twilight only; nautical and astronomical twilight come from the Horizons fixture (T-007). Polar cases are the Tromso 21 June and 21 December rows, which carry "continuously above/below" entries with null times.
  - Requirements: REQ-016
  - Depends on: T-003
  - Location: `scripts/fixtures/usno-events.mjs`, `scripts/fixtures/README.md`, `tests/fixtures/schema.ts`, `tests/fixtures/usno-events.json`
  - Contract: fixtures store inputs, original reference outputs, generator recipe, timestamp, versions, checksums, units, coordinate type, observer datum, frames, correction mode, thresholds and tolerance. Generators in `scripts/fixtures` need network once; `npm test` never does. Presets: Příbram 49.69 N 14.01 E, Praha 50.08 N 14.44 E, Ostrava 49.82 N 18.26 E, Cheb 50.08 N 12.37 E, Greenwich 51.48 N 0.00 E, Tromso 69.65 N 18.96 E, Melbourne 37.81 S 144.96 E, equator 0.00 N 15.00 E.
  - Details: the generator queries the USNO rise/set API (`aa.usno.navy.mil/api/rstt/oneday`) for held-out dates in 2000-2050 (solstices, equinoxes, 13 December 2026, polar-circle and shallow-crossing cases) and writes `tests/fixtures/usno-events.json` with a typed schema. The request carries only public coordinates and dates.
  - Acceptance criteria: REQ-016 criteria 1, 2, 3
  - Verify: `npx vitest run tests/unit/fixtures-schema.test.ts` validates every fixture file against the schema with no network

- [x] T-007 Generate the Horizons apparent-of-date and altitude fixtures
  - Outcome: `horizons-sun.json` holds 564 cases (47 instants: 40 spread over 2000-2049 plus 7 named, covering near-zenith at the equator, both poles and a Tromso lower transit; 47 geocentric RA/Dec of date plus 11 observers x 47 airless altitude and azimuth). Spot check: Pribram 2026-12-13T10:58Z gives altitude 17.146 and azimuth 179.97. The schema test still passes with the new file (5 tests).
  - Requirements: REQ-016
  - Depends on: T-006
  - Location: `scripts/fixtures/horizons.mjs`, `tests/fixtures/horizons-sun.json`
  - Details: JPL Horizons observer ephemeris for the Sun: apparent right ascension and declination of date (geocentric), and apparent altitude and azimuth for the preset observers, at held-out instants including near-zenith and near-pole cases. Records reference, surface and correction settings.
  - Acceptance criteria: REQ-016 criteria 1, 3, 5
  - Verify: `npx vitest run tests/unit/fixtures-schema.test.ts` still passes with the new file

- [x] T-008 Generate the equation of time, season and synthetic-root fixtures
  - Outcome: `usno-eot-seasons.json` holds 204 season cases (51 years x 4, USNO, minute resolution) and 120 equation-of-time cases (5 years x 24 dates at 12:00 UT); `synthetic-roots.json` holds 7 analytic cases with exact roots (two sine cases, narrow and wide pairs, a tangent, a touch-band case, a near miss). Schema test passes 7 tests. Deviation: USNO has no equation-of-time API, so the reference E is derived from JPL Horizons local apparent solar time (quantity 34); the E extremes check out (-13.77 min on 3 Feb 2026, +16.4 min in early November). The oracle that reimplements root finding by dense sampling is part of the T-011 test, not a fixture.
  - Requirements: REQ-016
  - Depends on: T-006
  - Location: `scripts/fixtures/usno-eot-seasons.mjs`, `tests/fixtures/usno-eot-seasons.json`, `tests/fixtures/synthetic-roots.json`
  - Details: USNO equation of time table samples and equinox and solstice instants for 2000-2050; synthetic analytic altitude functions (sinusoid with known roots, a same-sign bracket enclosing a root pair, a tangent) with their exact roots and an oracle that reimplements root finding with high-resolution sampling.
  - Acceptance criteria: REQ-016 criteria 1, 3, 4
  - Verify: `npx vitest run tests/unit/fixtures-schema.test.ts` passes

- [x] T-009 Implement the Earth provider, coverage and body data
  - Outcome: `npm test` passes (17 tests, 3 files) and `npm run check` reports 0 errors. Provider vs Horizons apparent RA/Dec of date: worst separation 0.00047 degrees over 47 instants (gate 0.10); a test shows the unrotated J2000 vector breaks the gate for 2040+ instants, so the rotation matters. `astronomy-engine` takes a bare number as J2000 days, so the provider always passes `new Date(ms)`. Out-of-coverage answers `{status:'unavailable', reason:'out-of-coverage'}` before 2000-01-01 and from 2051-01-01. `src/lib/version.ts` is generated by `scripts/write-version.mjs` (npm `prebuild`, `precheck`, Vitest `globalSetup`) and git-ignored. SvelteKit 3 differences, see Unresolved questions: `$lib` is removed, so imports use `#lib/<path>.ts` through the `imports` field of `package.json`.
  - Requirements: REQ-002, REQ-016
  - Depends on: T-007
  - Location: `src/lib/provider/earth.ts`, `src/lib/model/coverage.ts`, `src/lib/data/earth.json`, `src/lib/data/horizon.json`, `src/lib/version.ts`, `tests/unit/provider.test.ts`
  - Reuse: `astronomy-engine` 2.1.19 `GeoVector`, `Rotation_EQJ_EQD`, `RotateVector`, `EquatorFromVector`, `SunPosition`, `SiderealTime`
  - Contract: `export interface SunProvider { readonly id: string; readonly coverage: { fromMs: number; toMs: number }; sun(tMs: number): { raHours: number; decDeg: number; distanceAu: number }; eclipticLongitudeDeg(tMs: number): number; gastHours(tMs: number): number; }` and `export function createEarthProvider(): SunProvider;` Library route: sun() = EquatorFromVector(RotateVector(Rotation_EQJ_EQD(t), GeoVector(Sun, t, true))); SunPosition(t).elon for eclipticLongitudeDeg(); SiderealTime(t) for gastHours(). Coverage: `fromMs = Date.UTC(2000,0,1)`, `toMs = Date.UTC(2051,0,1)`; requests outside return `{status:'unavailable', reason:'out-of-coverage'}`. `MODEL_VERSION` = package version plus git short hash of `src/lib/model`; `DATA_VERSION` = sha-256 prefix of the data JSON files, both generated at build into `src/lib/version.ts`.
  - Details: `id` is `astronomy-engine@2.1.19`. The provider returns the Sun's geocentric apparent coordinates of date with no topocentric parallax. `earth.json` holds the body profile; `horizon.json` holds thresholds and `modelErrorDeg` (initial 0.05, a guess, replaced in T-012).
  - Acceptance criteria: REQ-002 criteria 1, 7, 8; REQ-016 criterion 5
  - Verify: `npx vitest run tests/unit/provider.test.ts` compares RA and declination with `horizons-sun.json` intermediate vectors and asserts an out-of-coverage instant returns the unavailable result

- [x] T-010 Implement observer geometry and the shadow model
  - Requirements: REQ-002, REQ-006
  - Depends on: T-009
  - Location: `src/lib/model/geometry.ts`, `tests/unit/geometry.test.ts`
  - Contract: `export interface ObserverPoint { latitudeDeg: number; longitudeEastDeg: number; poleMeridianEastDeg?: number }` `export function sunAltAz(p: SunProvider, o: ObserverPoint, tMs: number): { altitudeDeg: number; azimuthDeg: number | null; hourAngleHours: number; declinationDeg: number };` `export function shadow(altitudeDeg: number, azimuthDeg: number | null, gnomonM: number): { status: 'ok'; lengthM: number; bearingDeg: number } | { status: 'unavailable'; reason: 'zenith' | 'below-horizon' | 'night' };` altitude = asin(clamp(sinφ·sinδ + cosφ·cosδ·cosH, -1, 1)); azimuth = atan2(east, north) clockwise from north, null at zenith/nadir. Units: degrees at the API edge, radians inside `geometry.ts`.
  - Details: at exactly ±90 degrees latitude the pole meridian orients azimuth; no library call is made with a singular input. Shadow length is gnomon height divided by tan(altitude), bearing 180 degrees opposite the Sun.
  - Acceptance criteria: REQ-002 criterion 1; REQ-006 criteria 3, 4
  - Verify: `npx vitest run tests/unit/geometry.test.ts` checks altitude and azimuth within 0.10 degrees of `horizons-sun.json` (azimuth skipped within 1 degree of zenith) and the shadow cases at zenith, horizon and night
  - Outcome: 10 tests pass. Worst difference to Horizons: altitude 0.0047 deg over 517 cases, azimuth 0.0036 deg over 421 cases (gate 0.10). Shadow returns `zenith`, `below-horizon` (0 to -6 deg) and `night` (below -6 deg). The -6 deg night limit is my choice (civil twilight); REQ-006.4 does not fix it.

- [x] T-011 Implement the shared root finder and the event solver on synthetic functions
  - Requirements: REQ-002, REQ-004
  - Depends on: T-008
  - Location: `src/lib/model/events.ts`, `tests/unit/events-synthetic.test.ts`
  - Contract: `export type ThresholdId = 'rise-set' | 'center-geometric' | 'civil' | 'nautical' | 'astronomical';` `export const THRESHOLDS: Record<ThresholdId, number>; // -0.8333, 0, -6, -12, -18 (degrees, geometric center)` `export type EventCategory = 'crossing' | 'touch' | 'upper-transit' | 'lower-transit' | 'max-altitude' | 'min-altitude';` `export interface SolarEvent { id: string; category: EventCategory; threshold?: ThresholdId; instantUtcMs: number; uncertaintyMs?: number; altitudeResidualDeg?: number; direction: 'ascending' | 'descending' | 'stationary' | 'undetermined'; order: number; quality: 'ok' | 'grazing'; }` `export function findRoot(f: (tMs: number) => number, startMs: number, endMs: number, sampleMs: number, rootTolMs: number): number[];` `export function solveEvents(alt: (tMs: number) => number, startMs: number, endMs: number, thresholds: ThresholdId[], opts?: { sampleMs?: number; rootTolMs?: number }): { events: SolarEvent[]; topology: string };` Rules: (1) Sample alt at every sampleMs over [start - sampleMs, end + sampleMs) (padded, so a tangency at a row edge is found, then filtered to the half-open row [start, end)). (2) A sign change of alt-thr between neighbours brackets one root, refined by Brent to rootTolMs. (3) A slope sign change over three neighbours brackets an extremum, refined by golden-section on the two-span window; if sign(alt(ext)-thr) differs from both neighbours' sign, the two spans each hold one root (a pair narrower than sampleMs is found this way). (4) |alt(ext)-thr| < TOUCH_DEG = 0.005 deg is a 'touch', not a pair. (5) quality = 'grazing' when |d alt/dt| at the root < 0.05 deg per minute; uncertaintyMs = modelErrorDeg / |d alt/dt|, only for grazing and touch; altitudeResidualDeg is set for the same events. (6) Topology string = ordered list of `${threshold}:${direction}` and is asserted before times are compared. sampleMs default 600_000; rootTolMs default 100.
  - Details: `solveEvents` calls `findRoot` with `alt - threshold`. Event ids follow `${threshold|category}:${instantUtcMs}`.
  - Risk: new algorithm (root and extremum solver). Design mitigation: synthetic analytic cases with known roots, a pair narrower than the sample span, a tangent, and an independent high-resolution oracle before any Earth data is used.
  - Acceptance criteria: REQ-002 criterion 4; REQ-004 criteria 2, 4; REQ-016 criterion 4
  - Verify: `npx vitest run tests/unit/events-synthetic.test.ts` finds synthetic roots within 1 second, finds the close pair and the tangent, and asserts topology before times
  - Outcome: 18 tests pass (45 in the suite, 0 type errors). All 7 synthetic cases match in topology and within 1 s; the narrow pair is found while a plain sign scan finds none; the tangent at a row end is found in that row and absent from the next; slow crossings are `grazing` with residual and uncertainty. Deviation: `findRoot` is a plain sign scan, and `solveEvents` does the extremum work itself (the contract said it calls `findRoot`; it calls `brent` on breakpoint segments instead, because it needs the extremum breakpoints). Limit found: a root within the 100 ms tolerance of a row boundary can appear in both rows. T-016 must handle that.

- [x] T-012 Prove the Earth rise, set and twilight gates and measure the model error
  - Requirements: REQ-002, REQ-016
  - Depends on: T-009, T-010, T-011
  - Location: `tests/unit/events-earth.test.ts`, `src/lib/data/horizon.json`
  - Details: wire `sunAltAz` into `solveEvents` for the fixture observers; compare with `usno-events.json`. Crossings with altitude rate at least 0.05 degrees per minute must agree within 2 minutes; near-grazing cases check class, altitude residual and that the uncertainty interval covers the reference. Compute the 99th percentile of altitude residuals and write it as `modelErrorDeg` in `horizon.json`. Rise and set use the -0.8333 degree geometric center threshold once; civil, nautical and astronomical twilight use -6, -12 and -18.
  - Acceptance criteria: REQ-002 criteria 2, 5, 6; REQ-016 criteria 3, 5
  - Verify: `npx vitest run tests/unit/events-earth.test.ts` passes on all fixtures and prints the measured `modelErrorDeg`
  - Outcome: 6 tests pass (suite 51, 0 type errors). All 160 USNO cases match: 616 timed events found, no missing event, no extra event. 606 fast crossings: worst difference 31.9 s (gate 120 s). 10 grazing crossings (Tromso): class `grazing`, uncertainty covers the reference. Measured `modelErrorDeg`: p99 0.00231 deg (max 0.00391), after removing the 30 s minute-rounding of USNO; written as 0.0025 in `horizon.json` (was the 0.05 guess). A test keeps the stored value at or above the measured p99 and within 3x of it. Only civil twilight is covered by USNO; nautical and astronomical use the same code path and are covered by the synthetic multi-threshold test.

- [x] T-013 Implement solar noon, maximum altitude and the equation of time
  - Requirements: REQ-002, REQ-005, REQ-006
  - Depends on: T-010, T-011
  - Location: `src/lib/model/noon.ts`, `tests/unit/noon.test.ts`
  - Contract: `export function solarNoon(p: SunProvider, o: ObserverPoint, dayStartMs: number): { transitMs: number | null; maxAltitudeMs: number | null; maxAltitudeDeg: number | null; equationOfTimeMin: number };` `export function equationOfTimeMin(p: SunProvider, tMs: number): number;` E = apparent solar time - local mean solar time (positive when the Sun is ahead). Apparent solar time = gast - alpha + 12 h + longitude/15; mean solar time = UT + longitude/15 (UT ~ UTC, the provider's stated approximation). So E = wrap to [-12, 12) hours of (gastHours(t) - alphaHours(t) + 12 - utHours(t)), times 60, in minutes. No mean-longitude, aberration or nutation constants appear in noon.ts.
  - Details: upper and lower transit are found by root of the hour angle; maximum altitude by golden-section near the transit and reported separately. The formula `720 - E - 4 x longitude + offset` (minutes) is checked for the six comparison places.
  - Acceptance criteria: REQ-002 criterion 3; REQ-005 criterion 2; REQ-006 criteria 1, 2
  - Verify: `npx vitest run tests/unit/noon.test.ts` checks transit within 1 minute of USNO, E against the USNO table, and noon clock times within 1 minute of the formula
  - Outcome: 8 tests pass (suite 59, 0 type errors). Upper transit: 156 USNO cases, worst difference 30.0 s (the reference rounds to the minute; gate 60 s). Equation of time: 120 Horizons dates, worst difference 0.30 s (gate 3 s); extremes -14.2 min (11 Feb 2026) and +16.4 min (3 Nov 2026). The noon formula `720 - E - 4 x longitude + offset` matches within 1 minute at offsets 0, 60 and 345 for every 2026 case. Maximum altitude is separate: at Tromso on 20 Mar 2026 it falls 40.7 s from the transit. Notes: (1) a 24 h window can hold no transit in December (day length 24 h + 29 s), so `transitMs` is null there, as the contract allows. (2) I exported `extremum` from `events.ts` for reuse. (3) The reference E is Horizons quantity 34, not USNO (USNO has no such API); see the T-008 outcome.

- [x] T-014 Implement equinox and solstice instants
  - Requirements: REQ-002
  - Depends on: T-009, T-011
  - Location: `src/lib/model/seasons.ts`, `tests/unit/seasons.test.ts`
  - Contract: `export function seasonInstants(p: SunProvider, year: number): { marchEquinoxMs: number; juneSolsticeMs: number; septemberEquinoxMs: number; decemberSolsticeMs: number };` Roots of wrap180(eclipticLongitudeDeg(t) - target) for target = 0, 90, 180, 270, through findRoot (events.ts) with sampleMs = 86_400_000; the wrapped signed difference has no jump at the 0/360 seam.
  - Acceptance criteria: REQ-002 criterion 3
  - Verify: `npx vitest run tests/unit/seasons.test.ts` agrees within 5 minutes with `Seasons()` of astronomy-engine and the USNO table for every year 2000 to 2050
  - Outcome: 3 tests pass. USNO: 204 cases, worst difference 80.9 s (gate 300 s; the table rounds to the minute). `Seasons()` of astronomy-engine: worst difference 0.0 s, so that check is not independent of the provider (same library); the USNO table is the independent check. Exactly one root per target per year; the 180 degree jump roots are rejected by the residual filter.

- [x] T-015 Implement the civil clock (offsets, gap, fold, day boundaries)
  - Requirements: REQ-002, REQ-005
  - Depends on: T-003
  - Location: `src/lib/clock/civil.ts`, `tests/unit/civil.test.ts`
  - Contract: `export type Clock = | { kind: 'civil'; zoneId: string } | { kind: 'fixed-offset'; offsetMinutes: number } | { kind: 'local-mean-solar' } | { kind: 'apparent-solar' } | { kind: 'earth-utc' };` `export function offsetMinutes(zoneId: string, tMs: number): number;` `export function resolveLocal(zoneId: string, y: number, mo: number, d: number, h: number, mi: number): { kind: 'ok'; instantMs: number } | { kind: 'gap'; nextValidMs: number } | { kind: 'fold'; firstMs: number; secondMs: number };` `export function standardOffsetMinutes(zoneId: string, year: number): number;` `export function dayBoundaries(clock: RowClock, fromDate: string, days: number): { label: string; startMs: number; endMs: number | null; skipped?: true }[];` RowClock is Extract<Clock, { kind: 'civil' | 'fixed-offset' | 'earth-utc' }>, declared in `clock/civil.ts`. If a local midnight falls in a gap, the row starts at the first valid instant after it; in a fold it starts at the first occurrence. `standardOffsetMinutes` returns the smaller of the 1 January and 1 July offsets.
  - Details: offsets come from `Intl.DateTimeFormat` with `timeZoneName: 'longOffset'`; the tzdata version seen is recorded by the test run.
  - Acceptance criteria: REQ-002 criterion 7; REQ-005 criteria 4, 5, 6
  - Verify: `npx vitest run tests/unit/civil.test.ts` covers the Prague gap (29 March 2026) and fold (25 October 2026), UTC rollover, a +05:45 offset and the Pacific/Apia skipped day of 30 December 2011
  - Outcome: 15 tests pass (0 type errors). tzdata seen: 2026e (ICU 78.3, Node 26.15.1). Covered: Prague gap and fold with exact instants; 23 h and 25 h rows; UTC year and leap-day rollover; +05:45 (fixed offset and Asia/Kathmandu) starts at 18:15 UTC the evening before; Pacific/Apia 30 Dec 2011 row is `skipped` with `endMs: null` and its neighbours are 24 h; midnight gap (Sao Paulo 4 Nov 2018, 23 h row from 01:00) and midnight fold (Havana 1 Nov 2026, 25 h row from the first midnight); unknown zone throws. Contract addition: `DayBoundary` (the contract's inline row type, named; not `DayRow`, which T-016 owns) and `LocalResolution`. Limit: a zone with two changes within 4 days of one wall time is not handled (no such zone in 2000 to 2050).

- [x] T-016 Build daily rows: intervals, elapsed daylight and deltas
  - Requirements: REQ-003
  - Depends on: T-012, T-013, T-015
  - Location: `src/lib/model/rows.ts`, `tests/unit/rows.test.ts`
  - Contract: `export type Band = 'daylight' | 'civil' | 'nautical' | 'astronomical' | 'night';` `export interface RowInterval { band: Band; startMs: number; endMs: number }` `export type RowStatus = 'ok' | 'continuous-light' | 'continuous-dark' | 'touch' | 'transition-outside-row' | 'polar-meridian-ambiguous' | 'unavailable' | 'skipped-date' | 'out-of-coverage';` `export interface DayRow { label: string; startMs: number; endMs: number; elapsedS: number; intervals: RowInterval[]; eventIds: string[]; events: SolarEvent[]; daylightS: number; deltaDaylightS: number | null; status: RowStatus; reason?: string; utcOffsetsMin: number[]; }` `export function buildRows(p: SunProvider, o: ObserverPoint, clock: RowClock, fromDate: string, days: number): DayRow[];` Carry-in: the first interval's band is classified from alt at startMs and is part of intervals[0]; no separate field. local-mean-solar and apparent-solar clocks are display clocks for a selected instant (noon.ts), not row clocks. endMs is exclusive.
  - Details: rows include crossing and transit events (transits from `solarNoon`). Daylight is the sum of intersections of light intervals with the row, including intervals that cross midnight. `deltaDaylightS` is the signed change from the previous row.
  - Acceptance criteria: REQ-003 criteria 3, 5
  - Verify: `npx vitest run tests/unit/rows.test.ts` checks a 23-hour and a 25-hour Prague row for elapsed hours, summed daylight on a midnight-crossing interval, and signed deltas
  - Outcome: 12 tests pass (suite 89, 0 type errors). Prague rows are 23 h and 25 h with two UTC offsets each. Intervals cover each row with no gap and each interval's band equals the band at its midpoint altitude. Daylight at Pribram 13 Dec 2026 is within 120 s of USNO (8 h 10 min); the Melbourne UTC rows that split one daylight interval at midnight sum to the one-minute-sampling oracle within 120 s per row; deltas are null on the first row, equal to the difference of neighbours, negative before the solstice and positive after. Each row of the 23 h and 25 h days holds exactly one upper transit. Added early because rows could not be built without it: `skipped-date` and `out-of-coverage` rows (tested in T-017). Row edge case: a root within the 100 ms tolerance of a row boundary can appear in both rows (found in T-011); not reachable with real data in these tests, left for T-017's edge test.

- [x] T-017 Handle rows without events and verify the St Lucy window
  - Requirements: REQ-002, REQ-003, REQ-004
  - Depends on: T-016
  - Location: `src/lib/model/rows.ts`, `tests/unit/rows-edge.test.ts`, `tests/unit/st-lucy.test.ts`
  - Details: classify rows as continuous light, continuous dark, touch, transition outside the row, polar meridian ambiguous, unavailable, skipped date or out-of-coverage, each with a `reason`; never invent a sunrise or sunset at a touch; report "no astronomical darkness" when no interval is below -18 degrees; rows outside coverage get no intervals. The St Lucy test uses the USNO per-day values for 1 December 2026 to 6 January 2027 at Příbram: every row's sunrise, sunset and daylight value is within the 2-minute gate of the USNO value for that day, and each of earliest sunset, shortest daylight and latest sunrise falls on a day whose reference value is within 2 minutes of the reference extremum.
  - Acceptance criteria: REQ-002 criterion 8; REQ-003 criterion 9; REQ-004 criteria 1, 2, 3, 4, 5
  - Verify: `npx vitest run tests/unit/rows-edge.test.ts tests/unit/st-lucy.test.ts` covers the exact poles, both polar circles, the equator, Melbourne in December, Příbram in June, a tangency at a row edge and the St Lucy match rule
  - Outcome: 20 new tests pass (rows-edge 14, st-lucy 6; suite 113, 0 type errors). St Lucy: 37 days from 1 Dec 2026 to 6 Jan 2027, every sunrise, sunset and daylight value within 120 s of USNO (worst 51.5 s); earliest sunset on 12 Dec (reference gap 0 min), shortest daylight on 21 Dec (gap 1 min), latest sunrise on 31 Dec (gap 0 min). Statuses covered: exact poles with and without a pole meridian, Arctic and Antarctic circles, Tromso midsummer and midwinter, equator, Melbourne June vs December, Pribram June (`noAstronomicalDarkness`), mid-row touch, a tangency 1 s either side of midnight (each row owns exactly one), Apia skipped date, out-of-coverage rows (including a +01:00 row that starts before 2000), invalid observers and a throwing provider (`unavailable` with the cause). Additions beyond the task text: (1) fixture `usno-st-lucy.json` and its generator `scripts/fixtures/usno-st-lucy.mjs` (the task needs per-day USNO values, T-008 held only 20 dates); (2) optional `noAstronomicalDarkness` flag on `DayRow`. Bug found by the new tests and fixed in `events.ts`: a sample next to a touching extremum made a false crossing in the neighbouring segment, so a touch showed as a one-sided transition; the solver now skips both monotone pieces beside a touching extremum. The earlier T-011 row-boundary note stays: a root closer than 100 ms to a boundary can land in both rows (tangencies at 1 s are fine).

- [x] T-018 Implement scenario state, actions, the link codec and the store
  - Requirements: REQ-001, REQ-002, REQ-013
  - Depends on: T-015, T-009
  - Location: `src/lib/scenario/types.ts`, `src/lib/scenario/actions.ts`, `src/lib/scenario/url.ts`, `src/lib/scenario/store.svelte.ts`, `tests/unit/scenario.test.ts`
  - Contract: `export type Observer = { kind: 'preset'; siteId: string } | { kind: 'custom'; bodyId: 'earth'; latitudeDeg: number; longitudeEastDeg: number; datumId: 'wgs84'; heightM: number; poleMeridianEastDeg?: number };` `export type Physics = { kind: 'real'; bodyId: 'earth'; profileId: 'earth-2000-2050'; variant: EarthVariant };` `export type CalendarView = { kind: 'proleptic-gregorian' };` `export interface Scenario { schemaVersion: 1; instantUtcMs: number; observer: Observer; physics: Physics; clock: Clock; calendar: CalendarView; layerProfileId: 'earth-standard'; }` `export interface LinkVersions { providerId: string; modelVersion: string; dataVersion: string }` `export interface ViewState { fromDate: string; days: number; rowClock: RowClock; baselineDate?: string; magnifyK: number; panel: string; compare: Observer[] }` `export function encodeScenario(s: Scenario, view: ViewState, v: LinkVersions, lang?: 'cs' | 'en'): string;` `export function decodeScenario(fragment: string, current: LinkVersions): { scenario: Scenario; view: ViewState; lang?: 'cs' | 'en'; versionDiff: { field: keyof LinkVersions; link: string; current: string }[] } | { error: 'unsupported-version' | 'invalid' };` ScenarioAction = | { type: 'set-instant'; instantUtcMs: number } | { type: 'set-observer'; observer: Observer } | { type: 'set-clock'; clock: Clock } | { type: 'set-window'; fromDate: string; days: number } | { type: 'set-baseline'; date: string } | { type: 'set-compare'; slot: 1 | 2 | 3; observer: Observer | null } | { type: 'set-variant'; variant: EarthVariant } | { type: 'set-magnify'; k: number } | { type: 'open-panel'; panel: string }. The fragment is '#v1=' + base64url(JSON {scenario, view, versions, lang}). Clock rules: the row clock must be civil, fixed-offset or earth-utc; a preset switch changes the clock only if the clock was still the previous preset's default; a custom observer is valid only with a civil clock whose zone is in `Intl.supportedValuesOf('timeZone')` or a fixed offset.
  - Details: `store.svelte.ts` bumps one `revision` per user change and writes the fragment with SvelteKit `replaceState` and `pushState` from `$app/navigation` (replace while a slider moves, push on a committed change); it listens to `popstate` and re-decodes so Back restores the last committed selection. Instants are UTC epoch milliseconds. `EarthVariant` is imported from `model/teaching.ts` as a type only; until T-030 lands, define the union in `types.ts` and have `teaching.ts` re-use it.
  - Risk: persisted wire format (the link); design mitigation: versioned `#v1` envelope, `versionDiff` on decode, and an unsupported-version error path.
  - Acceptance criteria: REQ-001 criteria 5, 6; REQ-002 criterion 7; REQ-013 criterion 2
  - Verify: `npx vitest run tests/unit/scenario.test.ts` covers round trip, an unsupported version, a link from an older model version returning a non-empty `versionDiff`, invalid fields, and a revision bump per action
  - Outcome: 38 tests pass (suite 151, 0 type errors). Round trip keeps a custom observer with pole meridian, three compare observers, baseline, window and variant; the fragment is `#v1=` plus URL-safe base64 and re-encodes to the same text. `#v2=` and `schemaVersion: 2` give `unsupported-version`; a link made with other model and data versions gives a two-entry `versionDiff`; 21 forged payloads give `invalid` (latitude 91, longitude 190, unknown zone, 30 Feb, 0 and 400 days, 4 compare observers, custom observer on the UTC clock, unfit row clock, bad language, bad instant, bad variant, missing version, over 8192 characters, non-base64, non-JSON); an injected `__proto__` key is dropped. Revision rises by exactly 1 for each of the 9 action kinds and does not move when an action is refused (10 refusals). Clock rules tested: a preset switch follows the default only while the clock is still the old default; a learner's clock stays; a custom observer needs a civil or fixed-offset clock. Deviations: (1) `types.ts` also holds the parsers `parseScenario`, `parseView`, `parseObserver` and `parseClock` (they copy known fields only); (2) preset sites are not in this task, so `step` takes a `PresetClock` function (siteId to default clock) that T-024 will supply, and a preset id is checked only against it; (3) the revision rule and all logic sit in `actions.ts` (`step`) so they run in plain Vitest; `store.svelte.ts` is a thin rune wrapper over `step`, `encodeScenario` and `decodeScenario` with `pushState`/`replaceState` from `$app/navigation`. It type-checks but is not run by any unit test: the Vitest config has no Svelte plugin. The Back and Forward behaviour is therefore checked in the browser, not yet. Add it to the T-021 Playwright test. (4) Limits I chose, not in the task: days 1 to 366, magnifier 1 to 1000, fixed offset -720 to +840 whole minutes, height -500 to 9000 m, at most 3 compare observers, link at most 8192 characters.

- [x] T-019 Implement the worker, the coordinator and the main-thread fallback
  - Requirements: REQ-001, REQ-015
  - Depends on: T-017, T-018
  - Location: `src/lib/worker/protocol.ts`, `src/lib/worker/solver.worker.ts`, `src/lib/worker/coordinator.ts`, `src/lib/worker/inline.ts`, `tests/unit/coordinator.test.ts`
  - Contract: `export type Req = { revision: number; group: 'snapshot' | 'rows' | 'annual' | 'analemma'; scenario: Scenario; range?: { fromDate: string; days: number }; rowClock?: RowClock };` `export type Res = { revision: number; group: Req['group']; bundle: ResultBundle } | { revision: number; group: Req['group']; error: { code: string; message: string } };` `export type SlotKey = `${Req['group']}:${'main' | 'compare-1' | 'compare-2' | 'compare-3'}`;` `export interface Coordinator { request(slot: SlotKey, r: Req): void; onResult(cb: (slot: SlotKey, r: Res) => void): void; latestRevision(slot: SlotKey): number }` A response with revision < latestRevision(slot) is dropped. A request not yet started for the same slot is replaced by the newest, so scrubbing keeps at most one running and one queued request per slot. The views of a route swap together: the store holds results per slot and shows a new revision only when every slot visible on that route has completed it; until then the prior figures stay with "Updating". Without Worker, inline.ts runs the same functions in 4 ms chunks and rejects ranges over 120 days. A year-long rows request is split into 30-day chunks posted as partial results, and rows are memoized by (observer, row clock, date, variant). `ResultBundle`: `{ inputRevision, scenarioFingerprint (sha-256 hex of canonical JSON), providerId, modelVersion, dataVersion, coverage:{fromMs,toMs}, provenance:string[], snapshot?, rows?, annual?, analemma? }`.
  - Details: the `snapshot` payload holds `sunAltAz` output, local phases, clock readouts and the shadow result; `annual` and `analemma` are filled by tasks T-028 and T-030 through the same protocol (the groups already exist).
  - Acceptance criteria: REQ-001 criteria 1, 2, 3; REQ-015 criterion 4
  - Verify: `npx vitest run tests/unit/coordinator.test.ts` covers reverse-order responses, replacement of an unstarted request, atomic swap across slots, the inline fallback and the 120-day limit
  - Outcome: 17 tests pass (suite 168, 0 type errors). Queueing: of revisions 1, 2, 3 on one slot only 1 and 3 ever run; a reply older than the newest request is dropped (partials too, and a stale partial does not free the slot); late, repeated and unknown-id replies are ignored; a request older than the newest is refused; slots are independent; a failed worker gives a `worker-failed` error result and later requests still run. Atomic swap: old figures stay until every visible slot has the new revision, `updating` is true meanwhile, an overtaken revision is skipped, partial, old and hidden-slot results are ignored, an error result counts as finished. Answers: a snapshot (altitude, azimuth, local phase, shadow for a 1 m gnomon, four clock readouts with UTC offsets, equation of time, sha-256 scenario fingerprint equal for equal scenarios whatever the key order); worker settings (30-day units) and fallback settings (1-day units, 4 ms slices) give identical rows, equal to `buildRows`; a 70-day range arrives as two 30-day partials plus the final with real deltas; finished rows are reused (no provider call on a repeat) and only new dates are computed; coded errors for unknown observer, teaching variants, `annual` and `analemma` groups, out-of-coverage instants and bad ranges. Fallback: 121 days gives `range-too-large`, exactly 120 days works, and the event loop gets turns during a 120-day request. Deviations and limits: (1) added `compute.ts` (shared by the worker and the fallback; not in the task's file list) and `withDeltas` in `rows.ts` and the export of `dateAfter` in `civil.ts`; (2) partial results are an optional `partial: true` flag on `Res`, and a bundle carries `rowsRange`, both additions to the contract; (3) preset observers do not resolve until T-024 supplies the site table (`createContext({resolveObserver})` is the seam), so a preset gives `unknown-observer`; (4) `annual`, `analemma` and teaching variants answer with an error code until T-028 and T-030; (5) NOT verified in a real browser: `solver.worker.ts` and `createWorkerTransport` type-check, but nothing in the app imports them yet, so no build bundles them and no test starts a real `Worker`. The first task that imports it (T-025 or T-026) must start the worker, and a Playwright check must confirm it answers (also checks the CSP `worker-src 'self'`).

- [x] T-020 M0 checkpoint: record the provider decision and run the first deploy
  - Requirements: REQ-016, REQ-017
  - Depends on: T-005, T-012, T-013, T-014, T-017, T-019
  - Location: `docs/dev/project-management/specs/00019-solar-year/m0-evidence.md`
  - Details: write one page with the chosen provider and version, the library and data licenses, tzdata version seen, the measured `modelErrorDeg`, the fixture list with checksums, the result of every M0 gate, and any gate that failed. Push to `master`, wait for the Pages workflow, and confirm the five routes load by direct request. If a gate fails, stop and report; do not start M1.
  - Acceptance criteria: REQ-016 criterion 6; REQ-017 criterion 2
  - Verify: `npx vitest run tests/unit` passes with no network, `m0-evidence.md` exists, and the post-deploy smoke step of the Pages run is green
  - Outcome: all M0 gates pass, none failed; provider is astronomy-engine 2.1.19 (MIT); `modelErrorDeg` 0.0025 (measured p99 0.00231). `npm test` passes 168 tests in 14 files with no network, `npm run check` 0 errors, `m0-evidence.md` written, commit 1fbd41b pushed to `master`, Pages run 51183374862 green with the smoke step passing, Solar year CI run 51183375087 green, direct requests for the five routes and `poker/` return 200. Open items are listed in `m0-evidence.md` (worker and Back/Forward not yet run in a browser; SvelteKit 3 design amendment waits for the developer; USNO and Horizons terms of use not yet recorded). M1 is not started.

- [x] T-021 Add the message catalogs, the formatter and the content check
  - Requirements: REQ-011
  - Depends on: T-020
  - Location: `src/lib/content/i18n.ts`, `src/lib/content/messages/cs.json`, `src/lib/content/messages/en.json`, `scripts/check-content.ts`, `tests/unit/i18n.test.ts`
  - Reuse: `intl-messageformat` for ICU plural and select; term table of `05-content-i18n.md` (Czech and English names of destinations and clocks)
  - Details: messages use stable IDs with named variables; locale, time zone, units and calendar are independent settings. `check-content.ts` fails on a missing key, a placeholder mismatch, or a missing safety or lesson string in either language; add it as a CI step and an `npm run check:content` script.
  - Acceptance criteria: REQ-011 criteria 3, 4
  - Verify: `npx vitest run tests/unit/i18n.test.ts` covers Czech and English plurals and the check failing on a deliberately removed key
  - Outcome: `npx vitest run tests/unit/i18n.test.ts` passes 8 tests (Czech forms 1 den, 2 dny, 5 dní, 1,5 dne; check fails on a removed key, a safety string removed from both languages, a placeholder mismatch and bad ICU syntax). `npm run check:content` passes and is a CI step; `npm run check` 0 errors. Deviations: no lesson strings exist yet, so T-032 must add its own to the parity check (lesson files) or to `REQUIRED`; `edu/solar-year/CHANGELOG.md` was added. The Czech strings are agent drafts awaiting the developer's review (A7).

- [x] T-022 Add number, date and time formatting and locale-aware numeric input
  - Requirements: REQ-011
  - Depends on: T-021
  - Location: `src/lib/clock/format.ts`, `tests/unit/format.test.ts`
  - Details: `Intl`-based formatting for `cs-CZ` and `en-GB`, 24-hour time, tabular numerals; a parser that accepts the Czech decimal comma and unambiguous English numeric input and returns an error with a local example for anything else.
  - Acceptance criteria: REQ-011 criterion 5
  - Verify: `npx vitest run tests/unit/format.test.ts` covers `12,5`, `12.5`, `1 234,5`, an ambiguous `1,234` and non-numeric input
  - Outcome: `npx vitest run tests/unit/format.test.ts` passes 19 tests; `npm run check` 0 errors. Tabular numerals are a `.tabular-nums` class (also on tables) in `app.css`. Choice made here: `1,234` is refused as ambiguous in English, and read as 1.234 in Czech, where the comma is the decimal mark (a longitude such as `14,421` must work). Nothing in the app calls these functions yet.

- [x] T-023 Add preferences, the language switch and first-paint language
  - Requirements: REQ-001, REQ-011, REQ-013
  - Depends on: T-018, T-021, T-002
  - Location: `src/lib/storage/prefs.ts`, `src/lib/ui/LangSwitch.svelte`, `static/boot.js`, `src/routes/+layout.svelte`, `tests/unit/prefs.test.ts`, `tests/e2e/language.spec.ts`
  - Contract: `export interface Prefs { v: 1; lang: 'cs' | 'en'; clock24h: true; magnify: number }` `export function loadPrefs(): Prefs; export function savePrefs(p: Prefs): void;       // key 'solar-year:prefs'` `export function resetPrefs(): void;` The language switch reads **Čeština / English**, switches immediately, sets the document language, preserves route and state, keeps focus and announces the new screen title. First launch selects Czech and the Příbram preset.
  - Details: content renders after mount from synchronous `localStorage` or the `lang=` value in the fragment; no wrong-language text is prerendered.
  - Acceptance criteria: REQ-001 criterion 4; REQ-011 criteria 1, 2; REQ-013 criterion 5
  - Verify: `npx playwright test tests/e2e/language.spec.ts` checks the `html` `lang` attribute before first paint and after mount for a stored English preference and for an English link, focus and instant kept on switch, and no Czech flash
  - Outcome: `npx playwright test` passes 7 tests in Chromium (stored preference and English link set `lang` with the app bundle blocked, no Czech screen text ever appears, switching keeps route, link instant and focus and survives a reload); `prefs.test.ts` passes 16; `npm run check` 0 errors. `static/boot.js` already did its part and is unchanged. Added `content/lang.svelte.ts` (shared UI language) and `withLang` in `scenario/url.ts` (rewrites only the link language); the smoke test now expects the Czech title. The layout renders the screen title as `h1`. T-025 must call `store.setLang` from the switch once it creates the store, which keeps its own copy of the language. `Prefs.magnify` defaults to 10 as in the design, but `initialState` still sets `magnifyK` 1 (T-027 to settle). Not checked: focus in Safari and Firefox. After the session review: choosing the language a link already shows now stores it (8th browser test, seen failing first), the switch announces only at the switch, and `prebuild` runs the content check so the Pages build fails on a bad catalog too.

- [x] T-024 Add observer presets and custom observer validation
  - Requirements: REQ-008
  - Depends on: T-018
  - Location: `src/lib/data/sites.json`, `src/lib/scenario/actions.ts`, `tests/unit/sites.test.ts`
  - Contract: preset ids `pribram` (default) 49.69 N 14.01 E Europe/Prague; `praha` 50.08 14.44 Europe/Prague; `ostrava` 49.82 18.26 Europe/Prague; `cheb` 50.08 12.37 Europe/Prague; `greenwich` 51.48 0.00 Europe/London; `meridian-15e` 49.69 15.00 fixed +60; `norway-tromso` 69.65 18.96 Europe/Oslo; `equator` 0.00 15.00 fixed +60; `australia-melbourne` -37.81 144.96 Australia/Melbourne; `pole-north` 90.00 0.00 fixed +0 with pole meridian; `pole-south` -90.00 0.00 fixed +0 with pole meridian. Decimal degrees rounded to 0.01 degrees, approximate city centers, datum WGS84. The `meridian-15e` latitude is Příbram's.
  - Details: each preset records `approximate: true` for city centers and a `source` field; verify each coordinate against one named gazetteer and record the source (design open decision: any difference above 0.05 degrees is corrected). Custom coordinates: latitude validated to [-90, 90], longitude normalized to [-180, 180), civil zone or fixed offset required.
  - Acceptance criteria: REQ-008 criteria 1, 2, 4
  - Verify: `npx vitest run tests/unit/sites.test.ts` checks every preset against its source value, normalization of 190 to -170, rejection of latitude 91 and a custom site without a zone
  - Outcome: `npx vitest run tests/unit/sites.test.ts` passes 38 tests; full run 249 unit tests, 7 browser tests, `npm run check` 0 errors, build passes. City coordinates were checked against English Wikipedia on 2026-12-23; all are within 0.05 degrees, so none changed. `meridian-15e`, `equator` and the poles are definitions; both poles use pole meridian 0. The table is read by `model/coverage.ts` (`presetSite`), the store (`presetClock`) and the worker, which now resolves presets; one coordinator test used `pribram` as its unknown observer and now uses `atlantis`. `createCustomSite` requires a civil zone or fixed offset; T-025 must dispatch `set-clock` then `set-observer`, because `step` alone would let a custom observer keep the previous civil zone.

- [x] T-025 Build the scenario bar and the date and time controls
  - Requirements: REQ-001, REQ-005, REQ-006, REQ-010
  - Depends on: T-019, T-022, T-023, T-024
  - Location: `src/lib/ui/ScenarioBar.svelte`, `tests/e2e/scenario-bar.spec.ts`
  - Details: labeled date and time inputs, step buttons, day and time sliders, **Find solar noon** and **Set clock to 12:00**, zone selection, observer select and coordinates entry. A typed local time in a gap offers the next valid time and waits for a choice; in a fold it shows both offsets before committing. Changing the time zone changes labels only. Sliders use a temporary selection and replaceState; commits use pushState. All controls call the same actions.
  - Acceptance criteria: REQ-001 criteria 1, 3, 4; REQ-005 criteria 3, 4, 5; REQ-006 criterion 1; REQ-010 criterion 5
  - Verify: `npx playwright test tests/e2e/scenario-bar.spec.ts` covers the gap and fold prompts, Find solar noon landing on the transit, slider then Back restoring the committed selection, and an "Updating" status during a delayed worker response
  - Outcome: `npx playwright test` passes 17 tests in Chromium, 9 of them in `scenario-bar.spec.ts` (gap and fold wait for a choice, Find solar noon reads 11:58 and apparent solar 12:00, slider then Back and Forward, "Updating" with the old figure during a delayed answer, custom place, refused unknown preset). A real Worker answers under the CSP with no console error, which closes the T-019 limit; `npm run check` 0 errors; unit tests pass. Deviations: added `ui/session.svelte.ts` (store, worker, fallback), `scenario/selection.ts`, unit tests for it and for the store, and the Svelte plugin in `vitest.config.ts`; the bar is mounted on the Light & Time route. History: the first move of a slider pushes one entry and later moves replace it, because replacing from the start would overwrite the committed entry Back must restore. Arrow keys commit on Enter or on leaving the slider. Not checked: main-thread fallback in a browser.

- [x] T-026 Build the day rows and the accessible event table
  - Requirements: REQ-003
  - Depends on: T-025
  - Location: `src/lib/ui/DayRows.svelte`, `src/lib/ui/EventTable.svelte`, `src/routes/light-time/+page.svelte`, `tests/e2e/day-rows.spec.ts`
  - Reuse: `buildRows` results through the coordinator only; the views compute no event
  - Details: one strip per day on one horizontal elapsed-time axis with daylight, civil, nautical and astronomical twilight and night; every band has a text label or texture; marker for each crossing and transit linked to the shared selection; a focused row shows actual event times, elapsed daylight and the signed change from the previous row; 7-day, lesson-length and yearly windows with a yearly summary and a paginated table; Previous day, Next day and Jump to date work without the plot; DST rows label the skipped or repeated clock time and UTC offsets.
  - Acceptance criteria: REQ-003 criteria 1, 2, 4, 5, 8
  - Verify: `npx playwright test tests/e2e/day-rows.spec.ts` checks a keyboard-only walk of the rows, the table values equal the bundle values, a 25-hour row label, and the yearly paginated table
  - Outcome: `npx playwright test` passes 22 tests in Chromium, 5 of them in `day-rows.spec.ts` (keyboard walk and select, table cells equal to the worker's rows, 25-hour label with the repeated hour, yearly summary with 10 pages, St Lucy window of 37 days); `npm run check` 0 errors; unit tests pass. Deviations: added `ui/row-text.ts`, `offsetChange` in `clock/civil.ts`, `rowClock` in the rows bundle, and `selectInstant` and minute rounding in `scenario/selection.ts`, which the bar now uses too. Pages hold 37 days, strips and table alike. The summary shows for every window, so the St Lucy window names its extremes (REQ-003.9 values stay tested by T-014). Not checked: screen reader, narrow screen, forced colors (T-041).

- [x] T-027 Build the magnified delta plot
  - Requirements: REQ-003
  - Depends on: T-026
  - Location: `src/lib/ui/DeltaPlot.svelte`, `tests/e2e/delta-plot.spec.ts`
  - Details: secondary plot aligned to the rows with `x = zeroLine + k × (eventTime − referenceTime)`, a visible scale such as ×10 and a distinct zero line; the series breaks on missing or ambiguous matches; actual minute deltas stay in the table; magnification changes only the position, never events, durations, tables or exports; hidden when the basis or reference does not support a meaningful comparison.
  - Acceptance criteria: REQ-003 criteria 6, 7
  - Verify: `npx playwright test tests/e2e/delta-plot.spec.ts` toggles the magnifier and asserts table values unchanged and the plot hidden for an unsupported basis
  - Outcome: `npx playwright test` passes 26 tests in Chromium, 4 of them in `delta-plot.spec.ts` (magnifier off changes plot positions tenfold and leaves the table text unchanged, another reference day moves the minutes, plot hidden at the North Pole, series breaks at the start of the Tromsø polar night); `npm test` 259 pass, `npm run check` 0 errors, `npm run build` passes. The magnifier starts on at ×10 (`Prefs.magnify`, design default; `initialState` follows it) and off means ×1. Shifts compare all days on the UTC offset of the reference day, so a clock change does not show as a solar shift (after the Session B review, which found an hour of false shift from the second day after a change; a browser test covers it); the minutes are two new table columns. The same review fixed 11 more faults in T-025 to T-027, among them a yearly page that reset on every selection and window buttons that vanished with a rows error; `npm test` 264 pass and `npx playwright test` 30 after the fixes. The reference day is selectable (`set-baseline`), by default the first row of the window. Not checked: screen reader, narrow screen (T-041).

- [x] T-028 Build the clock panel, the annual noon curve and the noon panel
  - Requirements: REQ-005, REQ-006
  - Depends on: T-013, T-019, T-025
  - Location: `src/lib/model/noon.ts`, `src/lib/ui/NoonPanel.svelte`, `tests/unit/annual-noon.test.ts`, `tests/e2e/noon-panel.spec.ts`
  - Contract: `export function annualNoonCurve(p: SunProvider, o: ObserverPoint, clock: Clock, year: number): { dateIso: string; clockMinutes: number | null }[];`
  - Details: show civil, fixed-offset, local mean solar and apparent solar time with name, value, unit and UTC offset; show upper transit and maximum altitude as separate values where they differ; annual curve in civil, standard-offset and mean-solar bases with the real seasonal clock change as a step; the one-hour shift is a labeled what-if control that leaves the instant and the computed sky unchanged.
  - Acceptance criteria: REQ-005 criteria 1, 7; REQ-006 criteria 2, 6
  - Verify: `npx vitest run tests/unit/annual-noon.test.ts` checks the step at the Prague clock changes and the standard-offset basis; `npx playwright test tests/e2e/noon-panel.spec.ts` checks the one-hour control leaves the sky values unchanged
  - Outcome: `annual-noon.test.ts` (6 tests) and `noon-panel.spec.ts` (7 tests) pass (suite 279 unit and 49 browser tests, 0 type errors, build passes); commits 5e97cf8 and the review fix after it. Deviations: (1) `noonWithin` and `standardClock` added to `noon.ts`; (2) `annual` carries the selected day's solar noon and the site rows, and `Req.compare` is new; (3) the snapshot also returns fixed-offset and home civil readings; (4) no highest Sun is reported where the altitude only climbs or falls (poles); (5) the one-hour what-if is session state, not part of the link. Not checked: screen reader, Firefox, WebKit.

- [x] T-029 Build the sundial view
  - Requirements: REQ-006
  - Depends on: T-010, T-025
  - Location: `src/lib/ui/SundialView.svelte`, `tests/e2e/sundial.spec.ts`
  - Details: gnomon height input, shadow length and bearing from `shadow`, an unavailable state with the reason at zenith, below the horizon and at night, and a visible note on the exclusions (slope, clouds and terrain).
  - Acceptance criteria: REQ-006 criteria 3, 4, 5
  - Verify: `npx playwright test tests/e2e/sundial.spec.ts` checks a shadow value against the geometry test value, each unavailable reason, and the exclusions note
  - Outcome: `sundial.spec.ts` (5 tests) passes: shadow value, each unavailable reason (zenith through a built link), exclusions note, and the bearing from the reference meridian at a pole.

- [x] T-030 Implement the teaching variants and the analemma view
  - Requirements: REQ-007
  - Depends on: T-013, T-019, T-025
  - Location: `src/lib/model/teaching.ts`, `src/lib/model/analemma.ts`, `src/lib/ui/AnalemmaView.svelte`, `tests/unit/teaching.test.ts`, `tests/e2e/analemma.spec.ts`
  - Contract: `export type EarthVariant = 'real' | 'circular' | 'zero-tilt' | 'circular-zero-tilt';` `export function teachingProvider(v: EarthVariant): SunProvider;  // Kepler e=0.016709 or 0; obliquity 23.4393° or 0` Every variant takes mean longitude L0 = 280.46646 + 36000.76983*T + 0.0003032*T^2 (Meeus ch. 25, T in Julian centuries from J2000) as its mean sun, and returns gastHours = L0/15 + utHours - 12, so circular + zero tilt gives E = 0 to rounding. 'real' returns createEarthProvider(); the other three are labeled teaching models, never "real". `export function analemmaSamples(p: SunProvider, o: ObserverPoint, year: number, meanSolarHour: number): { dateIso: string; instantUtcMs: number; declinationDeg: number; equationOfTimeMin: number; altitudeDeg: number; azimuthDeg: number | null; visible: boolean }[];` Sampling rule: instant = Date.UTC(year, month, day) + (meanSolarHour - longitudeEastDeg/15) * 3_600_000, using the UTC date of the plotted day label even when the sum falls before 00:00 or after 24:00 UTC (for example Melbourne). No DST or civil zone is involved.
  - Details: the view plots declination against the equation of time with the current selection marked on the matching sample and any difference from the sampling time labeled; the sky projection marks points below the horizon as invisible. Reconcile the `EarthVariant` union defined in T-018 with this file.
  - Risk: new algorithm (teaching Kepler solver). Design mitigation: all four variants tested against the shared mean sun and the zero gate.
  - Acceptance criteria: REQ-007 criteria 1, 2, 3, 4, 5
  - Verify: `npx vitest run tests/unit/teaching.test.ts` asserts |E| below 1 second for `circular-zero-tilt` over a year and identical samples for two DST-different civil clocks; `npx playwright test tests/e2e/analemma.spec.ts` checks the marked sample
  - Outcome: `teaching.test.ts` (7 tests) and `analemma.spec.ts` (4 tests) pass. Deviations: (1) the variant applies to all figures of the scenario, with a label that follows the figures shown; (2) `variant-unavailable` and `group-unavailable` are gone; (3) `scenario-bar`, `day-rows`, `delta-plot` and `coordinator` tests were edited for the second table, the new readings and the removed error codes. Czech wording is an agent draft.

- [x] T-031 Build the site comparison panel
  - Requirements: REQ-005, REQ-008
  - Depends on: T-024, T-026
  - Location: `src/lib/ui/SiteComparison.svelte`, `tests/e2e/site-comparison.spec.ts`
  - Details: city table comparing the same date and clock policy for the equator, 15 degrees E, Cheb, Příbram, Ostrava and Greenwich; up to three comparison slots; the main view changes observer only when the learner chooses **Use this observer**.
  - Acceptance criteria: REQ-005 criterion 2; REQ-008 criterion 3
  - Verify: `npx playwright test tests/e2e/site-comparison.spec.ts` checks the table values against the formula within 1 minute and that comparison alone leaves the main observer unchanged
  - Outcome: `site-comparison.spec.ts` (2 tests) passes. Deviations: (1) comparison places are computed in the `annual:main` request, not in `rows:compare-*` slots; (2) **Use this observer** on a custom place first moves a solar or universal clock to the rows' clock. Not measured: annual and analemma run without yielding in the inline fallback (T-042).

- [x] T-032 Add the St Lucy lesson content and the source records
  - Requirements: REQ-009, REQ-011
  - Depends on: T-021
  - Location: `src/lib/content/lessons/st-lucy.json`, `src/lib/content/sources.json`, `scripts/check-content.ts`, `tests/unit/lesson.test.ts`
  - Contract: `Source`: `{ id, title, author, edition, locator, url, license, accessed }`; `Claim`: `{ id, type: 'physical'|'historical', statementKey, evidenceIds, review: 'documented'|'plausible'|'unresolved', scope }`. Lesson `st-lucy.json`: `{ id, anchor:{month:12,day:13}, verse:{cs, review:'candidate'|'reviewed'}, senseEn:{text, review:'candidate'|'reviewed'}, steps:[{id, kind:'ask'|'observe'|'vary'|'explain'|'transfer'|'reflect', actions:[ScenarioAction]}], claimIds }`.
  - Details: the verse is "Svatá Lucie noci upije, ale dne nepřidá." marked `candidate`; steps follow Ask, Observe, Change one variable, Explain, Transfer, Reflect and include the comparison with Příbram, northern Norway, the equator and southern Australia; each claim is tagged documented, plausible or unresolved and the historical claim is kept apart from the physical one; `check-content.ts` also validates every claim and source id and that no claim attributes the wording to a calendar reform or astronomical effect from date correlation alone.
  - Acceptance criteria: REQ-009 criteria 3, 4, 5, 8
  - Verify: `npx vitest run tests/unit/lesson.test.ts` validates the lesson against the schema, resolves every id, and fails on a lesson step whose action list is invalid
  - Outcome: `lesson.test.ts` (8 tests) and `npm run check:content` pass. USNO and Horizons terms are recorded in `sources.json` and under open item 5 of `m0-evidence.md`; no explicit data license was found for Horizons. The verse as worded was not found in any checked source (nearest: Čelakovský 1852, p. 456, "Lucie noci upije (a dne nepřidá)."), so it stays `candidate` and the claim about its wording is `unresolved`. Deviations: claims live in `sources.json` beside the sources; `content/lesson.ts` added (types, lesson dates moved to the chosen year, action check); `Source` has no review field, review status is on the claims. Czech text is an agent draft (A7).

- [x] T-033 Build the Calendar page and the lesson flow
  - Requirements: REQ-009, REQ-011
  - Depends on: T-026, T-032, T-023
  - Location: `src/routes/calendar/+page.svelte`, `src/lib/ui/LessonStep.svelte`, `tests/e2e/lesson.spec.ts`
  - Details: show the saying with a question; **Test in the lab** runs the lesson's action list and opens Light & Time with the St Lucy window, the Příbram observer and the chosen year; the prediction step never blocks continuing; verse and sense translation carry a visible "candidate wording" label while `review` is `candidate`; the original Czech verse keeps `lang="cs"` in English mode; a lesson-completion marker is stored locally with no score (storage in T-036 through `markLessonDone`).
  - Acceptance criteria: REQ-009 criteria 1, 2, 3, 4, 6, 7; REQ-011 criterion 6
  - Verify: `npx playwright test tests/e2e/lesson.spec.ts` walks the six steps in both languages without typing a prediction, checks the opened scenario, the `lang="cs"` attribute and the candidate label
  - Outcome: `lesson.spec.ts` passes 10 tests in Chromium (six steps in both languages, Test in the lab opens the window and Back returns, the lab finds the dates the lesson claims). Deviations: added `store.apply` so the action list is one history entry; `SourceList.svelte` shared with How we know; the covered years are 2000 to 2049, because the window ends in January. Notes typed in the lesson are not saved. The session review found that the table summary compared rounded minutes and named 10 December as the earliest sunset; it now compares exact times.

- [x] T-034 Build the How we know disclosure
  - Requirements: REQ-018
  - Depends on: T-019, T-021
  - Location: `src/lib/ui/HowWeKnow.svelte`, `tests/e2e/how-we-know.spec.ts`
  - Details: an optional disclosure on every result showing model version, data version and provider id from the result bundle, the sources used, the geocentric and UT1-equals-UTC approximations, and the method notes and equations; short prompts stay at the point of action.
  - Acceptance criteria: REQ-018 criteria 1, 2
  - Verify: `npx playwright test tests/e2e/how-we-know.spec.ts` opens the disclosure and compares the version strings with `src/lib/version.ts`
  - Outcome: `how-we-know.spec.ts` passes 2 tests: six disclosures (selected moment, day rows, noon, sundial, analemma, places) show the versions of their own figures and the sources; a teaching model is not called checked.

- [x] T-035 Build the start screen, navigation and the not-in-this-release pages
  - Requirements: REQ-010, REQ-011
  - Depends on: T-021, T-023
  - Location: `src/routes/+page.svelte`, `src/routes/+layout.svelte`, `src/routes/world-lab/+page.svelte`, `src/routes/fieldwork/+page.svelte`, `src/lib/ui/UnavailablePage.svelte`, `tests/e2e/navigation.spec.ts`
  - Details: four destinations (Calendar, Light & Time, World Lab, Fieldwork) in the navigation, a start screen with **Follow a proverb** and **Open the lab**, language switch and offline status on every route; World Lab and Fieldwork show a localized "not in this release" page naming what will come.
  - Acceptance criteria: REQ-010 criteria 1, 2, 3
  - Verify: `npx playwright test tests/e2e/navigation.spec.ts` visits all four destinations in both languages and checks the language switch is present on each
  - Outcome: `navigation.spec.ts` passes 6 tests, including direct reload of each destination and keeping the scenario link across navigation. Offline status on every route is not here yet: T-038 adds it (REQ-010 criterion 3 is half met until then).

- [x] T-036 Implement lesson progress, reset and export
  - Requirements: REQ-013
  - Depends on: T-023
  - Location: `src/lib/storage/progress.ts`, `src/lib/storage/export.ts`, `src/lib/ui/DataControls.svelte`, `tests/unit/progress.test.ts`
  - Contract: `export function markLessonDone(lessonId: string, atMs: number): Promise<void>;       // IndexedDB 'solar-year' v1, store 'lessonProgress'` `export function lessonDone(lessonId: string): Promise<number | null>;` `export function resetPrefs(): void; export function resetProgress(): Promise<void>;   // each clears only its own scope (REQ-013.7)` `export function exportProgress(): Promise<string>;   // JSON text, envelope {v:1, units, clock context, lessonProgress[]} (REQ-013.6); no import in this spec`
  - Details: one transaction per write through `idb`; on a storage failure keep the activity in memory and show the export action; the reset controls name their scope; no import feature exists, so no payload is accepted.
  - Risk: persisted schema (IndexedDB `solar-year` v1). Design mitigation: versioned database and an `onupgradeneeded` migration path for later stores.
  - Acceptance criteria: REQ-013 criteria 5, 6, 7, 8
  - Verify: `npx vitest run tests/unit/progress.test.ts` (with `fake-indexeddb`) covers write failure, each reset clearing only its scope, and the export envelope
  - Outcome: `progress.test.ts` passes 5 tests; full run 292 unit and 69 browser tests (Chromium), `npm run check` 0 errors, build passes. The controls are on the Calendar page. Added the `fake-indexeddb` dev dependency. When the browser refuses a progress reset, the markers stay and the page says so. Not checked: Firefox, WebKit, screen reader (T-041).

- [ ] T-037 Implement the service worker
  - Requirements: REQ-012
  - Depends on: T-020, T-035
  - Location: `src/service-worker.ts`, `tests/unit/service-worker.test.ts`
  - Reuse: `$service-worker` exports `build`, `files`, `prerendered`, `version`
  - Contract: Precache = $service-worker build + files + prerendered paths (the five route HTML files) under the base path. Cache name `solar-year-${version}`; activate deletes only caches that start with `solar-year-` and differ from the current one, and only when `clients.matchAll()` shows no open page on the old version (otherwise the old cache stays until the next activation). Kill switch: a build with `KILL_SW=1` replaces the worker by one that clears `solar-year-` caches and unregisters itself. fetch: same-origin GET; the request path maps `<base>/calendar` and `<base>/calendar/` to the cached calendar HTML; unknown paths fall back to the start page. page -> SW: {type:'GET_STATUS'} => {version:string; cached:number; total:number; ready:boolean; bytes:number}; {type:'SKIP_WAITING'}
  - Details: a new release downloads and validates its cache before it waits for activation; open tabs keep their version; activation happens on a deliberate reload or a safe idle point; a failed install leaves the previous complete release in place.
  - Risk: service worker lifecycle on a shared origin. Design mitigation: prefixed cache names, deletion only when no client uses the old version, a `KILL_SW=1` build and the rollback steps of the design.
  - Acceptance criteria: REQ-012 criteria 3, 4, 5
  - Verify: `npx vitest run tests/unit/service-worker.test.ts` with a fake `caches` and `clients` covers prefix-only deletion, deferred deletion while an old client is open, failed install keeping the old cache, and the kill-switch build

- [ ] T-038 Add the offline status, the manifest and the offline end-to-end tests
  - Requirements: REQ-010, REQ-012
  - Depends on: T-037
  - Location: `src/lib/ui/OfflineStatus.svelte`, `static/manifest.webmanifest`, `static/icons/`, `tests/e2e/offline.spec.ts`
  - Details: show **Ready offline** only when `cached === total` and the worker controls the page; otherwise show **Prepare offline** with progress and retry; the manifest uses relative `start_url` `.` and `scope` `.`.
  - Acceptance criteria: REQ-010 criterion 4; REQ-012 criteria 1, 2
  - Verify: `npx playwright test tests/e2e/offline.spec.ts` prepares, goes offline, and reloads each of the five routes directly in both languages at the production base path; also simulates a quota failure and a failed update, and checks an old `solar-year-` cache is removed while a foreign cache name survives

- [ ] T-039 Add the offline size gate
  - Requirements: REQ-012
  - Depends on: T-037
  - Location: `scripts/check-size.mjs`, `.github/workflows/solar-year-ci.yml`
  - Details: gzip the precache set (build, files and the prerendered route HTML) and fail above 15 MiB; print the size; run it after `npm run build` in CI.
  - Acceptance criteria: REQ-012 criterion 6
  - Verify: `node scripts/check-size.mjs` exits 0 on the build and exits non-zero when run with a 1 KiB limit (`--limit 1024`)

- [ ] T-040 Verify privacy, CSP and untrusted input handling end to end
  - Requirements: REQ-013
  - Depends on: T-033, T-035
  - Location: `tests/e2e/privacy.spec.ts`, `tests/unit/no-html.test.ts`
  - Details: record every request across all routes and the lesson and assert all are same-origin; assert no permission prompt; assert the CSP and referrer meta tags are present on every route; assert an external citation opens only on click and sends no scenario fragment; a unit test fails if any source file contains `{@html`.
  - Acceptance criteria: REQ-013 criteria 1, 3, 4, 8
  - Verify: `npx playwright test tests/e2e/privacy.spec.ts` and `npx vitest run tests/unit/no-html.test.ts` pass

- [ ] T-041 Add the accessibility suite
  - Requirements: REQ-011, REQ-014
  - Depends on: T-026, T-033, T-035
  - Location: `tests/e2e/a11y.spec.ts`, `docs/dev/project-management/specs/00019-solar-year/a11y-voiceover.md`
  - Details: `@axe-core/playwright` on every route in both languages at 320 CSS px, at 400% zoom emulation, in forced colors and with reduced motion; keyboard-only walk of the scenario bar, the rows and the lesson; checks for contrast, target size, band labels, no automatic orbital playback and Czech glyph rendering with 30% label growth; write the manual VoiceOver/Safari checklist with the date and result, and state that NVDA/Firefox is not covered.
  - Acceptance criteria: REQ-011 criterion 7; REQ-014 criteria 1, 2, 3, 4, 5, 6
  - Verify: `npx playwright test tests/e2e/a11y.spec.ts` passes; `a11y-voiceover.md` holds the completed manual pass

- [ ] T-042 Add the performance measurement
  - Requirements: REQ-015
  - Depends on: T-026
  - Location: `scripts/perf.mjs`, `.github/workflows/solar-year-ci.yml`
  - Details: Playwright against the production build, unthrottled and with `Emulation.setCPUThrottlingRate` 4 (A6, a guess calibrated on the first CI run), at least 30 runs of an instant preview on a warm cache and of an Earth 37-day grid; assert p95 below 150 ms and 1 second; also time a year-long rows request and record it; write build id, browser and profile with each result.
  - Acceptance criteria: REQ-015 criteria 1, 2, 3
  - Verify: `node scripts/perf.mjs` exits 0 and writes a result file listing 30 or more runs per profile with build id, browser and profile

- [ ] T-043 Add the print stylesheet
  - Requirements: REQ-003, REQ-014
  - Depends on: T-026
  - Location: `src/app.css`, `tests/e2e/print.spec.ts`
  - Details: tables print legibly in monochrome with units and source captions; band textures survive monochrome; navigation and controls are hidden in print.
  - Acceptance criteria: REQ-014 criterion 4
  - Verify: `npx playwright test tests/e2e/print.spec.ts` emulates print media and asserts the table and captions are visible and controls hidden

- [ ] T-044 Final end-to-end verification, documentation and cleanup
  - Requirements: REQ-001, REQ-010, REQ-012, REQ-017
  - Depends on: T-038, T-039, T-040, T-041, T-042, T-043
  - Location: `README.md`, `docs/dev/project-management/specs/00019-solar-year/m1-evidence.md`
  - Details: write a short `README.md` (what the app is, run, test, build, fixtures, deploy, rollback and the kill switch); run the whole unit, e2e, axe, size and perf suites on the production build; write `m1-evidence.md` with build id, fixture set, browsers, devices and every gap; remove scratch files; confirm the published site and the `poker` site both load.
  - Acceptance criteria: REQ-001 criterion 5; REQ-010 criterion 4; REQ-012 criterion 2; REQ-017 criterion 3
  - Verify: `npm test`, `npx playwright test`, `node scripts/check-size.mjs` and `node scripts/perf.mjs` pass; the post-deploy smoke step is green and `m1-evidence.md` exists

## Completion criteria

- [ ] Every task above is checked, each with its one-line `Outcome:`.
- [ ] The M0 evidence page and the M1 evidence page exist and record every gate result.
- [ ] The published site and the `poker` site both load after the last deploy.

## Unresolved questions

- Which Earth provider passes the fixtures? Resolves when T-012 and T-020 report the gate results.
- Which gazetteer verifies the preset coordinates? Resolves when T-024 records the source in `sites.json`.
- Where does M0 end? Resolves when T-020 passes as the checkpoint before T-021.
- Who reviews the Czech wording and the English sense translation (A7)? Resolves when the developer names a reviewer or accepts developer-only review, before the lesson is published.
- What does the 4x CPU slowdown (A6) mean on a CI runner? Resolves when T-042 first runs there.
- What is the latency budget for a year-long rows request? Resolves when T-042 records the first measurement.
- Does M0's checkpoint require the first Pages deploy? Resolves as required in T-020, unless the developer says green build only.
