# Q&A log: 00019 solar-year

## Discovery 2026-12-13

- Classification: existing code (rule SR-INT-053). The repo holds source files and package manifests (`poker/`, `svelte/*`, `rust/*`, `python/`, `hardware/`). The target `edu/solar-year/` is empty, so for this spec the work is greenfield inside an existing repo. Basis: `rg --files` over the repo root.
- Instruction files: no `AGENTS.md` or `CLAUDE.md` in the repo. Only the global instructions apply.
- Coverage, read in full: `idea.md`; the package `README.md`, `01-product-pedagogy.md`, `03-architecture.md`, `08-testing-roadmap.md`; `.github/workflows/pages.yml`; `svelte/hello-world/package.json`. Skimmed: none. Not looked at yet: package docs `02`, `04`, `05`, `06`, `07`, `09` and `design/`, other `svelte/*` apps, `python/`, `rust/`, `hardware/`.
- D1: The package is an implementation specification for a bilingual (Czech/English) SPA/PWA for learners aged 11+. It names SvelteKit, TypeScript, `adapter-static`, a web worker for computation, IndexedDB, and a service worker for offline use. Source: package `README.md`, `03-architecture.md`.
- D2: The package declares five milestones M0-M4 with 19 acceptance checks A01-A19, and says the fixtures and the implementation "remain to be built". Numeric tolerances and budgets are "proposed release gates". Source: `08-testing-roadmap.md`, `README.md`.
- D3: The build order is Earth first (M0-M2), other worlds later (M3), then the world builder (M4). Source: `08-testing-roadmap.md`.
- D4: `.github/workflows/pages.yml` publishes only the folders in `SITES` (now `poker`) by copying them as-is into `_site/<folder>`, under `https://tbouska.github.io/playground/<folder>/`. It runs no build step, so a SvelteKit app would need the workflow extended and a `base` path set. Source: `.github/workflows/pages.yml`.
- D5: The existing Svelte apps are tutorial-grade (SvelteKit 1, Svelte 3, `adapter-auto`) and give no convention to reuse for SvelteKit 2 or Svelte 5. Source: `svelte/hello-world/package.json`.
- D6: The package asks for a restrictive Content Security Policy and a no-referrer policy. GitHub Pages cannot set response headers, so these need `<meta>` tags. Source: `03-architecture.md`, `.github/workflows/pages.yml`.
- D7: The product boundary forbids accounts, tracking, live APIs, location requests and live weather. Source: `01-product-pedagogy.md`.

## Q1 - Scope (2026-12-13)

- Question: The package covers five milestones M0-M4 and 19 acceptance checks. What scope should spec 00019 cover? Options: M0+M1 Earth pilot (recommended), M0 only, all of M0-M4.
- Answer: "M0+M1 Earth pilot (Recommended)"
- Reading (Q1 scope): spec 00019 covers M0 (evidence and foundation) and M1 (Earth pilot) only. M2-M4 become later specs. The M1 gate is A01-A08 and A13 for the Earth slice, plus the St Lucy lesson verified against an independent reference set (D2).

## Q2 - Spec setup (2026-12-13)

- Question: Accept spec type feature, workflow order requirements-first, profile standard? Options: accept all three (recommended), design-first, quick profile.
- Answer: "Accept all three (Recommended)"
- Reading: spec type `feature`, workflow order `requirements-first`, profile `standard`. Spec folder `docs/dev/project-management/specs/00019-solar-year/` created with `.config.kiro` and `.specflow.json`. Correction (see Q3 below for hosting): the question text listed "all four dimensions high" and then mixed ratings. The ratings stand as requirement clarity medium, scope breadth high, codebase impact low, problem complexity high.

## Q3 - Hosting (2026-12-13)

- Question: Should this spec include publishing to GitHub Pages? Options: yes, extend `pages.yml` (recommended); no, local build only; separate workflow.
- Answer: "Yes, extend pages.yml (Recommended)"
- Reading: the spec requires a CI build of `edu/solar-year` and deployment under `/playground/solar-year/` through the existing `pages.yml`, without breaking the `poker` site (D4). CSP and no-referrer policy go in `<meta>` tags because Pages sets no headers (D6). Direct route refresh must work on that host.

## Q4 - Navigation in this release (2026-12-13)

- Question: In the M0+M1 release, what should the navigation show? Options: two live and two marked soon (recommended); only the two live destinations; Earth-only World Lab too.
- Answer: "Two live, two marked soon (Recommended)"
- Reading: Calendar (St Lucy lesson only) and Light & Time are live. World Lab and Fieldwork have reserved routes and a localized "not in this release" page that explains what comes later. The Earth circular and zero-tilt comparison controls needed by the analemma and St Lucy lesson live inside Light & Time, not in World Lab.

## Q5 - Performance devices (2026-12-13)

- Question: Check A13 names "a mid-range phone and laptop". Which devices should the requirement name? Options: CI throttled browser (recommended); your own devices; both.
- Answer: "CI throttled browser (Recommended)"
- Reading: the speed gate runs in CI on headless Chromium. A fixed CPU slowdown stands in for the mid-range phone (the factor is `(guess)`, 4x proposed) and an unthrottled run stands in for the laptop. Each gate needs at least 30 runs and records the build ID and browser. No real-device run is required in this spec.

## Q6 - Screen-reader checks (2026-12-13)

- Question: Which screen-reader checks should this spec require for A08? Options: VoiceOver/Safari plus automated checks (recommended); VoiceOver and NVDA both; automated only.
- Answer: "VoiceOver/Safari + automated (Recommended)"
- Reading: one manual VoiceOver/Safari pass per release, plus automated axe and keyboard checks in CI at 320 CSS px and 400% zoom. The package allows an "equivalent documented pair" (`08-testing-roadmap.md`, A08). The spec records that NVDA/Firefox is not covered.

## Q7 - Numeric gates (2026-12-13)

- Question: Should the requirements adopt the package's proposed Earth numeric gates (0.10 degrees Sun direction; 2 minutes rise/set and twilight for ordinary crossings; 1 minute upper transit; 5 minutes equinox/solstice; 1 second synthetic roots) as release gates? Options: adopt as written (recommended); adopt, tuned after M0 fixtures; tighter gates.
- Answer: "Adopt as written (Recommended)"
- Reading: the requirements state the package numbers as pass conditions. They stop being `(guess)` (this answers A2). If M0 fixtures show a number is unachievable, this spec reopens.

## Review: requirements.md 2026-12-13

- 1 | Blocking | REQ-005.2 has no measurable result | option 1 applied (formula with 1-minute tolerance) | resolved
- 2 | Non-blocking | Set is large for one spec | option 1 applied (keep one spec, slices named under unresolved questions) | resolved
- 3 | Non-blocking | 15 MiB target written as a gate without measure | option 1 applied (gate, measured on release build, CI fails above) | resolved
- 4 | Non-blocking | REQ-016 bundles fixtures and learner disclosure | option 1 applied (disclosure moved to new REQ-018) | resolved
- 5 | Non-blocking | Out of scope removes the body seam M3 needs | option 1 applied (extensibility constraint added) | resolved
- 6 | Question | Offline source records not addressed | option 1 applied (REQ-009 criterion 8) | resolved

## Q8 - Open guesses and questions (2026-12-13)

- Question: The draft holds two guesses (A6 CPU slowdown 4x, A7 developer reviews Czech text) and four unresolved questions. Save them listed, resolve A6 and A7 now, or spike the model first?
- Answer: "Save them listed (Recommended)"
- Reading: A6, A7 and the four unresolved questions stay in `requirements.md` as written. The design approval must accept each by name.

## Q9 - Earth solar engine (2026-12-17, design)

- Question: Which engine should compute the Sun position and events for Earth? Options: astronomy-engine (recommended); own Meeus-style solver; suncalc or similar.
- Answer: "astronomy-engine (Recommended)"
- Reading: use `astronomy-engine` 2.1.19 as a position-only provider (apparent right ascension, declination, sidereal time). Own code does geometry, the root and extremum solver, rows and clocks, because the library's `SearchAltitude` is unreliable near extrema (read in its `astronomy.d.ts`). The M0 fixtures still decide; an own series stays the fallback behind `SunProvider`.

## Review: design.md 2026-12-17

Tier 2 (standard profile; the design touches a persistent store on the learner's device and is expected to live more than six months). Pre-pass by an isolated reviewer (general-purpose subagent, Read tool only), one pass so far.

- 1 | Blocker | No production owner for equinox and solstice instants (REQ-002.3) | fixed by the author: `model/seasons.ts`, `eclipticLongitudeDeg` on `SunProvider`, test against `Seasons()` and USNO | resolved
- 2 | Blocker | Precache omits prerendered route HTML | fixed by the author: precache `build`, `files`, `prerendered`; route mapping; per-route offline e2e; size gate counts them (the `prerendered` export exists in the installed `@sveltejs/kit` 3.5.3 types) | resolved
- 3 | Blocker | Scenario link carries no model, data or provider version (REQ-001.5) | fixed by the author: `LinkVersions` in the encoded payload, `versionDiff` on decode, decode test | resolved
- 4 | Non-blocker | Back button wiring and SvelteKit history API | fixed by the author: `$app/navigation` `pushState`/`replaceState`, popstate re-decode, e2e test | resolved
- 5 | Non-blocker | Per-group revisions drop comparison results; no coalescing | fixed by the author: slot keys, replace unstarted request | resolved
- 6 | Non-blocker | Export and reset have no owner | fixed by the author: `resetPrefs`, `resetProgress`, `exportProgress`, `export.ts`, tests; REQ-013.8 stated as no import feature | resolved
- 7 | Non-blocker | Cache naming and cleanup on a shared origin; manifest scope | fixed by the author: `solar-year-` prefix, relative `start_url` and `scope` | resolved
- 8 | Non-blocker | Solver extremum rules, touch tolerance, grazing uncertainty | fixed by the author: rules (1) to (6) in `events.ts`, `TOUCH_DEG` 0.005, uncertainty formula, padded windows | resolved
- 9 | Non-blocker | Unexplained sunset gap against the 2-minute gate; library calls not pinned | fixed by the author: USNO API check shows the probe matches within 15 s for rise, transit, set and civil dusk (the earlier gap was a wrong memory, not a model difference); geocentric route named (`GeoVector`, `EquatorFromVector`) | resolved
- 10 | Non-blocker | Performance claim measured the wrong workload | fixed by the author: claim reworded, `perf.mjs` measures the real solver | resolved
- 11 | Question | Equation of time terms, teaching-model mean sun, analemma sampling instant | fixed by the author: terms, shared L0, sampling rule written out | resolved
- 12 | Question | Row construction for non-civil clocks, midnight in a gap or fold, carry-in | fixed by the author: `RowClock` restricted to civil, fixed-offset, earth-utc; gap and fold rule; carry-in in `intervals[0]` | resolved

Verification pass (one, same package plus the Tier 2 material) walked with the developer:

- 13 | Blocker | Provider route gives J2000, not of-date coordinates | option 1 applied (rotate with `Rotation_EQJ_EQD`; Horizons apparent-of-date fixture in M0) | resolved
- 14 | Blocker | Equation of time formula cannot give zero for teaching variants | option 1 applied (E from sidereal time and right ascension; variants supply their own `gastHours`; USNO table fixture) | resolved
- 15 | Blocker | seasons.ts cannot be built on solveEvents | option 1 applied (shared `findRoot`; wrapped signed longitude difference; daily sampling) | resolved
- 16 | Non-blocker | REQ-002.5 altitude residual missing; uncertainty understated | applied by the author on the developer's choice ("apply my recommendation to each"): `altitudeResidualDeg`, `modelErrorDeg` replaced by measured p99 in M0, coverage test | resolved
- 17 | Non-blocker | One revision across views; comparison slots too few | applied by the author: one store revision on every request, atomic swap per route, three comparison slots | resolved
- 18 | Non-blocker | Link omits view state; ScenarioAction and LinkVersions sources undefined | applied by the author: `ViewState` in the link, `ScenarioAction` union, `version.ts` | resolved
- 19 | Non-blocker | Clock model gaps | applied by the author: row clock rule, `standardOffsetMinutes`, custom-site validation, `out-of-coverage` row status | resolved
- 20 | Non-blocker | Old-tab cache cleanup; no rollback or kill switch; no post-deploy smoke | applied by the author: delete only when no client on the old version, `KILL_SW=1` build, rollback steps, smoke step | resolved
- 21 | Non-blocker | Language at first paint contradicts prerender and storage | applied by the author: neutral prerendered shell, external `boot.js`, e2e check of `lang` | resolved
- 22 | Question | Premortem: REQ-003.9 match rule, lesson review flag, yearly latency, toolchain pin | applied by the author: per-row USNO match rule, `review` fields with a visible "candidate wording" label, chunking and memoization, exact versions and lockfile | resolved

## Assumptions made without asking (change any of them)

- A1: Tests and fixtures come before the solver, as the package's M0 build order says (`08-testing-roadmap.md`). The thin end-to-end slice is the M0 gate: one Earth control case, one adversarial root case, direct route refresh, one keyboard-testable daylight row.
- A2: Numeric tolerances in `08-testing-roadmap.md` are proposed release gates (D2). The requirements adopt them and mark each `(guess)` until you confirm it.
- A3: Only the St Lucy proverb is in scope for the M1 trail. The package says other proverbs need attestation and review before publication (package `README.md`).
- A4: Reference fixtures come from USNO and Horizons (package `08-testing-roadmap.md`). They are built offline once and committed. CI runs without network.
- A5: No existing repo code is reused. `svelte/*` apps use SvelteKit 1 and Svelte 3 (D5), so the app starts fresh on current SvelteKit and Svelte.
