# M0 evidence: Earth provider and model gates

Spec: 00019-solar-year. Task: T-020. Written 2026-12-22. Code: `edu/solar-year`, tasks T-001 to T-019.

## Decision

Use **astronomy-engine 2.1.19** (MIT) as the Earth provider (`astronomy-engine@2.1.19`). All M0 gates pass against independent references. No gate failed.

The library gives the Sun in the J2000 frame. The provider rotates it to the equator of date and reads RA and declination. That step is required: the unrotated J2000 position is more than 0.10 degrees away from Horizons, and a test enforces this.

## Gate results

| Gate | Reference | Measured | Limit |
|---|---|---|---|
| Sun RA and declination of date | JPL Horizons, 47 instants | worst 0.00047 deg | 0.10 deg |
| Altitude (no refraction) | Horizons, 517 cases | worst 0.0047 deg | 0.10 deg |
| Azimuth | Horizons, 421 cases (poles and zenith skipped) | worst 0.0036 deg | 0.10 deg |
| Rise, set, civil twilight | USNO, 160 days, 606 fast crossings | worst 31.9 s | 120 s |
| Grazing crossings | USNO, 10 cases at Tromso | class `grazing`, uncertainty covers the reference | covers |
| Upper transit | USNO, 156 cases | worst 30.0 s | 60 s |
| Equation of time | Horizons local apparent solar time, 120 dates | worst 0.30 s | 3 s |
| Equinoxes and solstices | USNO, 204 cases (2000 to 2050) | worst 80.9 s | 300 s |
| Synthetic roots, pair, tangent | exact analytic values, 7 cases | all within 1 s; narrow pair and tangent found | 1 s |
| St Lucy window | USNO, 37 days at Pribram | worst 51.5 s; earliest sunset 12 Dec, shortest day 21 Dec, latest sunrise 31 Dec, all within 1 minute of the reference extreme | 120 s |
| Civil clock | Prague gap and fold, Apia skipped day, +05:45, midnight gap and fold | 15 tests pass | exact |
| Link codec, actions | forged and round-trip links | 38 tests pass | exact |
| Coordinator, fallback | manual transport and real computation | 17 tests pass | exact |

Suite: 14 files, 168 tests, no network. Type check: 0 errors, 0 warnings. Browser: 1 smoke test passes at `/playground/solar-year`.

`astronomy-engine` `Seasons()` agrees with the model to 0.0 s. This is not an independent check, because it is the same library. The USNO table is the independent check.

## Model error

Measured `modelErrorDeg`: 99th percentile 0.00231 degrees (max 0.00391), after removing the half-minute rounding of USNO. Stored in `src/lib/data/horizon.json` as 0.0025. A test keeps the stored value at or above the measured percentile. The touch band is 0.005 degrees, so the model error is smaller than the band.

## Versions and data

- Runtime: Node 26.15.1, ICU 78.3, tzdata **2026e** (seen by the civil clock test).
- Library licenses: astronomy-engine MIT; Svelte and SvelteKit MIT; intl-messageformat BSD-3-Clause; idb ISC; Source Sans 3 and Baskervville (fontsource) OFL-1.1.
- Reference data: USNO Astronomical Applications API 4.0.1 and JPL Horizons API 1.2 (DE441). Both are US government sources. **Their terms of use are not yet recorded**; T-032 stores source records with license and review status, and must record them.

| Fixture | Cases | Source | Checksum (sha-256 of cases) |
|---|---|---|---|
| `usno-events.json` | 160 | USNO rise/set, 8 sites, 20 dates | `c51a29076866c58c6c1c7a24dc973a96530034663a4123695430d7c0e077881f` |
| `usno-st-lucy.json` | 37 | USNO rise/set, Pribram, 1 Dec 2026 to 6 Jan 2027 | `28a354f11c2b01f44dceb589cf08428df20afb8d53b055d72a40502677ca19c5` |
| `usno-eot-seasons.json` | 324 | USNO seasons (204) and Horizons equation of time (120) | `eb914db0f0394755b6905ecb79acd044a35b4190176fb47c5354649f05473072` |
| `horizons-sun.json` | 564 | Horizons Sun, RA/Dec and altitude/azimuth | `282a32cce562440cff760f2f6978c28842f2bfee720a6e6068b3589ff68af4b1` |
| `synthetic-roots.json` | 7 | analytic sine and parabola functions | `5bb1fbb55d52474cd5f8520ce6806ed44d672a3cae9b1dfaddb3281a46e3c535` |

Generated 2026-12-22 by the scripts in `edu/solar-year/scripts/fixtures`.

## Defects found and fixed during M0

- Event solver: a sample next to a touching extremum made a false crossing, so a touch looked like a one-sided transition. Fixed in `events.ts`; the mid-row touch test fails on the old code.
- Provider: a bare number passed to the library means J2000 days, not milliseconds. Every call passes a `Date`.

## Open items (not gate failures)

1. **Not verified in a real browser:** the Web Worker (`solver.worker.ts`) and the Back/Forward restore of the link (`store.svelte.ts`). Nothing in the app imports them yet. the first task that imports them (T-025 or T-026) must start them and add a Playwright check, including the CSP `worker-src 'self'`.
2. **Accepted as implementation notes by the developer on 2026-12-23; `design.md` stays as approved.** Facts found in T-001 and T-009 for SvelteKit 3.5.3; behavior and contracts are unchanged, only names differ from `design.md`: (1) no `svelte.config.js`; options go flat into the `sveltekit()` call in `vite.config.ts`. (2) `tsconfig.json` extends `$app/tsconfig`, not `.svelte-kit/tsconfig.json`. (3) `$lib` is removed; code imports `#lib/<path>.ts` through the `imports` field of `package.json`. (4) `$service-worker` is removed; T-037 must use `immutable`, `assets` and `prerendered` from `$app/manifest`, `version` from `$app/env`, and `resolve` from `$app/paths`. Where `design.md` says `$lib`, `svelte.config.js` or `$service-worker`, read the replacement above. This note lives here because an edit to the "Unresolved questions" text in `tasks.md` stales its approval.
3. Preset sites and their default clocks do not exist yet (T-024). A preset observer gives `unknown-observer` until then.
4. Row boundary: a root closer than 100 ms to a row boundary can appear in both rows. A tangency 1 s from the boundary is correct. Not reachable with the fixtures; no fix made.
5. **Terms of use, recorded 2026-12-25 (T-032);** the app's copy is in `edu/solar-year/src/lib/content/sources.json`.
   - USNO ([Privacy and Security Notice](https://aa.usno.navy.mil/about/PrivacyNotice)): "All information on this site is considered public information and may be distributed or copied unless otherwise specified. Use of appropriate byline/photo/image credits is requested." No API-specific terms or rate limit were found.
   - JPL Horizons: **no explicit data license was found.** The [manual](https://ssd.jpl.nasa.gov/horizons/manual.html) asks for the citation "Giorgini, JD and JPL Solar System Dynamics Group, NASA/JPL Horizons On-Line Ephemeris System, data retrieved YYYY-MON-DD". The [SSD API fair use policy](https://ssd-api.jpl.nasa.gov/) asks for one request at a time, cached results, and a `User-Agent` with product, version and contact, and forbids embedding the API in a website. The app never calls it; only `scripts/fixtures/horizons.mjs` does, offline.

## Deploy

Commit 1fbd41b pushed to `master` on 2026-12-22.

- Pages run 51183374862: build 16 s, deploy 10 s, post-deploy smoke step passed.
- Solar year CI run 51183375087: check, test, build and Playwright all passed (43 s).
- Direct requests returned 200 for `/playground/solar-year/`, `calendar`, `light-time`, `world-lab`, `fieldwork` and for `/playground/poker/`.
- The live page sends the CSP meta with `worker-src 'self'` and starts as `lang="cs"`.
