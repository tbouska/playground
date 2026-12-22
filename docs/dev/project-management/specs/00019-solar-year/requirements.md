# Requirements: Solar Year Earth pilot (M0+M1)

Sources: docs/dev/project-management/intake/processed/00019-solar-year

## Purpose

Learners aged 11+, parents and teachers have no tool that tests a Czech seasonal saying against real sunlight data. This spec builds the first release of `solar-year`, a bilingual (Czech/English) offline-capable web app. It covers the evidence foundation (M0) and the Earth pilot (M1) of the supplied package: one verified solar model for Earth, daylight rows, clocks, noon, sundial, analemma, site comparison and the St Lucy lesson.

## Scope

In scope: package milestones M0 and M1 (Q1), in `edu/solar-year/`. This means the shared scenario state, the Earth solar model and event solver, the reference-fixture pipeline, the Calendar and Light & Time destinations, Czech and English content, the offline shell, and publishing to GitHub Pages (Q3).

Glossary: a day row is one labeled day shown as a strip of daylight, twilight and night. Solar noon is the instant the Sun crosses the local meridian (upper transit). A scenario is the instant, observer, model and clock that drive every figure.

## Assumptions

- A1: Tests and fixtures come before the solver, as the package's M0 build order says. Source: `08-testing-roadmap.md`, Q-log A1.
- A2: Real Earth validation covers 2000-2050. Source: `04-scientific-model.md` ("Propose modern Earth validation for 2000-2050").
- A3: Only the St Lucy proverb ships in the M1 trail. The other candidate proverbs need attestation and review. Source: package `README.md`, Q-log A3.
- A4: Reference fixtures come from USNO and JPL Horizons. They are built once offline, committed, and CI runs without network. Source: `08-testing-roadmap.md`, Q-log A4.
- A5: No code from the existing `svelte/*` apps is reused. They use SvelteKit 1 and Svelte 3. Source: D5.
- A6: The CPU slowdown factor that stands in for a mid-range phone is 4x. `(guess)`
- A7: Czech UI strings and the English sense translation are drafted by the agent and reviewed by the developer. A Czech-language content reviewer for publication of the proverb is a separate gate. Source: `05-content-i18n.md` (publication workflow). `(guess)`

## Requirements

### REQ-001: One linked scenario

Source: the idea (`08-testing-roadmap.md`, A01; `02-ux-flows.md`)

**User story:** As a learner, I want every chart, table and sky view to show the same date, time and place, so that I can compare them without confusion.

#### Acceptance criteria

1. WHEN the learner changes date, time or observer from any control or plotted point THE SYSTEM SHALL update every visible figure to one input revision.
2. WHEN results for superseded inputs arrive after newer ones THE SYSTEM SHALL display only the newest completed revision.
3. WHILE a new result is being computed THE SYSTEM SHALL keep the last complete figure visible with an "Updating" status.
4. WHEN the learner switches language, route or display clock THE SYSTEM SHALL keep the instant and observer unchanged.
5. WHEN a scenario link is opened THE SYSTEM SHALL reproduce the scenario within the same model version, and SHALL show the version difference first when the original data version is unavailable.
6. WHEN the learner moves a slider THE SYSTEM SHALL NOT add a browser history entry per step, and Back SHALL restore the last committed selection.

### REQ-002: Earth solar model accuracy

Source: the idea (`04-scientific-model.md`, `08-testing-roadmap.md` numerical validation); Q7

**User story:** As a teacher, I want the app's times to match trusted references, so that I can show students real evidence.

#### Acceptance criteria

1. THE SYSTEM SHALL compute Earth Sun direction within 0.10 degrees angular separation of a matched reference, outside comparisons of azimuth alone near zenith.
2. THE SYSTEM SHALL compute Earth rise, set and twilight crossings within 2 elapsed minutes of aligned references, for crossings whose absolute altitude rate is at least 0.05 degrees per minute.
3. THE SYSTEM SHALL compute Earth upper transit within 1 minute and equinox and solstice instants within 5 minutes of a precise reference.
4. THE SYSTEM SHALL find synthetic analytic roots within 1 second, and SHALL return the same output for the same input.
5. WHEN a crossing is near-grazing (below the rate in criterion 2) THE SYSTEM SHALL report event class, altitude residual and an uncertainty interval instead of a point-time claim.
6. THE SYSTEM SHALL use the standard Earth horizon threshold (geometric center at about -0.8333 degrees) for rise and set, apply refraction once, and use -6, -12 and -18 degrees for civil, nautical and astronomical twilight.
7. THE SYSTEM SHALL store modern instants as UTC epoch milliseconds, independent of zone, date label and language.
8. IF a requested interval is outside the covered range THEN THE SYSTEM SHALL return an explicit unavailable or partial-coverage result, never an extrapolation.

### REQ-003: Daily daylight rows

Source: the idea (`02-ux-flows.md` "Daily daylight rows"; `08-testing-roadmap.md`, A02)

**User story:** As a learner, I want to stack daily rows of daylight, so that I can see how sunrise, sunset and day length change.

#### Acceptance criteria

1. WHEN a date window is chosen THE SYSTEM SHALL show one row per day with daylight and the twilight bands present, event markers for each crossing and transit, and an accessible table of the same values.
2. THE SYSTEM SHALL offer 7-day, lesson-length and yearly windows, where the yearly view has a summary and a paginated table.
3. THE SYSTEM SHALL compute elapsed daylight from the intersection of all light intervals with the row, including intervals that cross midnight.
4. THE SYSTEM SHALL show for each focused row the actual event times, elapsed daylight and the signed change from the previous row.
5. WHEN a civil-time row has 23 or 25 hours THE SYSTEM SHALL plot elapsed time, label the skipped or repeated clock time and UTC offsets, and report correct elapsed hours.
6. WHEN the learner turns on the magnifier THE SYSTEM SHALL change only the position in the delta plot, with a visible scale and a zero line, and SHALL leave events, durations, tables and exports at actual values.
7. THE SYSTEM SHALL hide the magnifier when the chosen basis or reference does not support a meaningful comparison.
8. THE SYSTEM SHALL provide Previous day, Next day and Jump to date controls that work without the plot.
9. WHEN the St Lucy window (1 December to 6 January) is shown THE SYSTEM SHALL show earliest sunset, shortest daylight and latest sunrise matching an independent reference set.

### REQ-004: Days with missing or unusual events

Source: the idea (`04-scientific-model.md` "Events"; `08-testing-roadmap.md`, A06)

**User story:** As a learner exploring polar sites, I want the app to say why a sunrise is missing, so that I do not get a wrong or blank answer.

#### Acceptance criteria

1. IF a day has no rise or no set THEN THE SYSTEM SHALL show the interval evidence and state which case applies: continuous light, continuous darkness, a transition outside the row, a horizon touch, an ambiguous polar meridian, or unavailable computation.
2. IF the Sun only touches the threshold THEN THE SYSTEM SHALL report a touch and SHALL NOT invent a sunrise or sunset.
3. IF no interval is below -18 degrees THEN THE SYSTEM SHALL state "no astronomical darkness", even when the Sun sets.
4. THE SYSTEM SHALL handle events that cross a row boundary using half-open row assignment, and SHALL carry in the lit or dark state at the start of the row.
5. THE SYSTEM SHALL pass tests at the exact poles, both polar circles, near tangencies, the equator, and southern-hemisphere seasons.

### REQ-005: Civil, mean-solar and apparent-solar clocks

Source: the idea (`02-ux-flows.md` "Noon, analemma and time"; `08-testing-roadmap.md`, A03)

**User story:** As a learner, I want to compare clock time with sun time, so that I can see why noon is not at 12:00 everywhere.

#### Acceptance criteria

1. THE SYSTEM SHALL show civil, fixed-offset, local mean solar and apparent solar time for the selected instant with name, value, unit and UTC offset.
2. WHEN places share one fixed offset and latitude THE SYSTEM SHALL show apparent solar noon earlier by 4 minutes per degree of east longitude, within 1 minute of 720 - E - 4 x longitude + offset (minutes), for the equator, 15 degrees E, Cheb, Příbram, Ostrava and Greenwich.
3. WHEN a time zone is changed THE SYSTEM SHALL change labels only, not the instant.
4. IF a typed local time falls in a Prague DST gap THEN THE SYSTEM SHALL offer the next valid time and require a choice.
5. IF a typed local time falls in a Prague DST fold THEN THE SYSTEM SHALL show both offsets before committing.
6. THE SYSTEM SHALL pass tests for UTC rollover, a non-hour offset, and a region that skipped a calendar day.
7. THE SYSTEM SHALL offer the one-hour clock shift as a labeled what-if control that leaves the instant and computed sky unchanged.

### REQ-006: True solar noon and sundial

Source: the idea (`02-ux-flows.md`; `08-testing-roadmap.md`, A04)

**User story:** As a learner, I want to find true solar noon and see a shadow, so that I can link the Sun's position to the clock.

#### Acceptance criteria

1. WHEN the learner chooses Find solar noon THE SYSTEM SHALL set the instant to the selected observer's upper transit, and the apparent solar clock SHALL read noon to display precision.
2. WHERE upper transit and maximum altitude differ visibly THE SYSTEM SHALL show them as separate labeled values.
3. THE SYSTEM SHALL compute shadow length as gnomon height divided by tan(altitude), with bearing opposite the Sun.
4. IF the Sun is at the zenith, at or below the horizon, or at night THEN THE SYSTEM SHALL return a physically valid result or an explicit unavailable state, with the reason.
5. THE SYSTEM SHALL state the exclusions of the shadow model: slope, clouds and terrain.
6. THE SYSTEM SHALL show an annual noon curve in civil, standard-offset and mean-solar bases, with the real seasonal clock change shown as a step.

### REQ-007: Analemma and Earth comparison controls

Source: the idea (`04-scientific-model.md` "Solar time, seasons and analemma"; `08-testing-roadmap.md`, A05)

**User story:** As a learner, I want to see why solar noon drifts through the year, so that I can tell which cause (orbit shape or axis tilt) does what.

#### Acceptance criteria

1. THE SYSTEM SHALL plot the analemma from samples at a fixed local mean solar time, producing the same plot regardless of DST and calendar label.
2. THE SYSTEM SHALL offer Earth models for real Earth, circular orbit only, zero tilt only, and circular orbit plus zero tilt, using one common mean-motion and epoch convention.
3. WHEN the circular, zero-tilt, uniform-spin, aligned-phase model is selected THE SYSTEM SHALL give an equation of time within 1 second of zero.
4. WHEN the current selection is shown on the analemma THE SYSTEM SHALL point to the correct sample, and SHALL label any difference between the current time and the sampling time.
5. THE SYSTEM SHALL mark points below the horizon in the sky projection as invisible.

### REQ-008: Earth site comparison

Source: the idea (`02-ux-flows.md` "Navigation and shared controls"; `08-testing-roadmap.md` M1)

**User story:** As a learner, I want to compare my town with other places, so that I can see how latitude and longitude change daylight and noon.

#### Acceptance criteria

1. THE SYSTEM SHALL provide observer presets for Příbram (default), Praha, Ostrava, Cheb, Greenwich, the 15 degrees E meridian, northern Norway, the equator, southern Australia and the exact poles, and SHALL mark approximate city centers.
2. THE SYSTEM SHALL accept manually entered coordinates and SHALL validate latitude to [-90, 90] and normalize longitude to [-180, 180).
3. WHEN a comparison panel shows another site THE SYSTEM SHALL move the main view only after the learner chooses Use this observer.
4. THE SYSTEM SHALL require an explicit zone or fixed offset for civil display when a custom site does not supply one.

### REQ-009: Calendar destination and the St Lucy lesson

Source: the idea (`01-product-pedagogy.md` "Activity details"; `02-ux-flows.md` "Calendar to observation"); Q1; A3

**User story:** As a learner, I want to start from a saying and test it, so that I can decide whether it holds.

#### Acceptance criteria

1. THE SYSTEM SHALL show the St Lucy saying ("Svatá Lucie noci upije, ale dne nepřidá.") with a question, on the Calendar destination.
2. WHEN the learner chooses Test in the lab THE SYSTEM SHALL open Light & Time with the St Lucy window, the Příbram observer and the chosen year set.
3. THE SYSTEM SHALL offer the sequence Ask, Observe, Change one variable, Explain, Transfer, Reflect, and SHALL let the learner continue without typing a prediction.
4. THE SYSTEM SHALL compare Příbram with northern Norway, the equator and southern Australia in the lesson.
5. THE SYSTEM SHALL keep the historical explanation of the saying separate from the physical test, with each claim tagged documented, plausible or unresolved, and SHALL NOT attribute the wording to a calendar reform or astronomical effect on the basis of date correlation.
6. THE SYSTEM SHALL keep the lesson usable as a science lesson while the wording or historical claims remain unattested.
7. THE SYSTEM SHALL keep a local lesson-completion marker with no public score.
8. THE SYSTEM SHALL store, for each source and claim a lesson cites, the citation, locator, license and review status in the app, so that each source is identifiable offline.

### REQ-010: Navigation and destinations

Source: Q4; the idea (`02-ux-flows.md`)

**User story:** As a user, I want stable places to go, so that I can find and share what I need.

#### Acceptance criteria

1. THE SYSTEM SHALL provide four destinations with their own routes: Calendar, Light & Time, World Lab and Fieldwork, and a start screen with Follow a proverb and Open the lab.
2. WHEN a user opens World Lab or Fieldwork THE SYSTEM SHALL show a localized "not in this release" page that says what will come.
3. THE SYSTEM SHALL keep the language switch and offline status available on every route.
4. WHEN a route is opened directly or refreshed THE SYSTEM SHALL serve that route without error, in both languages.
5. THE SYSTEM SHALL provide labeled date and time inputs, step buttons, and day and time sliders, all using the same actions.

### REQ-011: Czech and English parity

Source: the idea (`05-content-i18n.md`; `08-testing-roadmap.md`, A12 as it applies to M1)

**User story:** As a Czech or English speaker, I want the full app in my language, so that I can learn without translation friction.

#### Acceptance criteria

1. WHEN the app starts for the first time THE SYSTEM SHALL select Czech and the Příbram preset.
2. WHEN the learner picks a language THE SYSTEM SHALL switch immediately, set the document language, keep route and state, keep focus, and announce the new screen title.
3. THE SYSTEM SHALL store UI text under stable IDs with named variables and ICU plural and select rules, and SHALL keep locale, time zone, units and calendar as independent settings.
4. IF a core string, a safety string or a lesson string is missing in either language THEN THE SYSTEM SHALL fail the build.
5. THE SYSTEM SHALL accept Czech decimal comma and unambiguous English numeric input, and SHALL show local examples.
6. THE SYSTEM SHALL keep the original Czech verse visible with `lang="cs"` in English mode, with a reviewed English sense translation marked as such.
7. THE SYSTEM SHALL render Czech diacritics correctly and SHALL tolerate at least 30% label growth.

### REQ-012: Offline use and updates

Source: the idea (`03-architecture.md` "Offline and persistence"; `08-testing-roadmap.md`, A07)

**User story:** As a teacher, I want the app to work without internet in class, so that a lesson does not depend on school wifi.

#### Acceptance criteria

1. WHEN all required assets validate and an active service worker controls the app THE SYSTEM SHALL show "Ready offline", and SHALL otherwise show Prepare offline with progress and retry.
2. WHEN the app is offline after preparation THE SYSTEM SHALL load both languages and direct links to every route.
3. WHEN a new release is available THE SYSTEM SHALL download and validate it before offering activation, keep open tabs on their version, and activate on a deliberate reload or safe idle point.
4. IF an update fails, quota is exceeded or the browser evicts the cache THEN THE SYSTEM SHALL keep the previous complete release, protect saved data, or return the user to a clear preparation state.
5. THE SYSTEM SHALL remove obsolete caches after active clients have switched.
6. THE SYSTEM SHALL keep the compressed Earth offline core (the precache set) at 15 MiB or less, measured on the release build, and CI SHALL fail above it.

### REQ-013: Privacy, storage and security

Source: the idea (`03-architecture.md`; `01-product-pedagogy.md` "Boundaries"); D6, D7

**User story:** As a parent or teacher, I want a tool with no accounts or tracking, so that students can use it safely.

#### Acceptance criteria

1. THE SYSTEM SHALL make only same-origin requests at first load, and SHALL use no analytics, advertising, third-party fonts, automatic location, live API, or device permission prompt.
2. THE SYSTEM SHALL keep scenario state in a versioned URL fragment, so that hosting logs receive only the route.
3. THE SYSTEM SHALL open external citations only on interaction, and SHALL NOT send the scenario fragment as a referrer.
4. THE SYSTEM SHALL set a restrictive Content Security Policy and a no-referrer policy appropriate to the final bundle, using `<meta>` tags where the host cannot set headers.
5. THE SYSTEM SHALL store language and display choices in a small versioned preferences record, and lesson completion in separate versioned device storage with transactional writes.
6. IF storage fails THEN THE SYSTEM SHALL keep the current activity in memory and offer export.
7. THE SYSTEM SHALL offer a reset that clears only the scope its control names.
8. THE SYSTEM SHALL treat imported JSON and note text as untrusted, render plain text only, and reject unsupported payloads without changing existing records.

### REQ-014: Accessibility

Source: the idea (`06-design-system.md`; `08-testing-roadmap.md`, A08); Q6

**User story:** As a learner who uses a keyboard, screen reader or large text, I want every control and result to be usable, so that I can complete a lesson.

#### Acceptance criteria

1. THE SYSTEM SHALL meet WCAG 2.2 AA, including 4.5:1 text contrast, 3:1 contrast for large text, chart marks and focus, and the minimum target size.
2. THE SYSTEM SHALL provide keyboard access to every control, a semantic data table with header associations, an event list and a text summary for every chart.
3. THE SYSTEM SHALL work at 320 CSS px, at 400% zoom, with large text, in forced-colors mode and with reduced motion, and SHALL start no orbital playback automatically.
4. THE SYSTEM SHALL pair every band color with a text label or texture.
5. THE SYSTEM SHALL pass automated axe and keyboard tests in CI.
6. THE SYSTEM SHALL record one manual VoiceOver/Safari pass per release, and SHALL state that NVDA/Firefox is not covered.

### REQ-015: Speed and size

Source: the idea (`08-testing-roadmap.md`, A13); Q5

**User story:** As a learner on a modest phone, I want the app to react quickly, so that scrubbing the date feels live.

#### Acceptance criteria

1. WHEN an instant preview is requested on a warm cache THE SYSTEM SHALL respond with p95 under 150 ms, measured over at least 30 runs on the unthrottled laptop profile and on headless Chromium with a 4x CPU slowdown (A6).
2. WHEN an Earth 37-day grid is requested THE SYSTEM SHALL deliver it within 1 second at p95 under both profiles.
3. THE SYSTEM SHALL record build ID, browser and profile with each measurement.
4. IF a browser cannot use a web worker THEN THE SYSTEM SHALL limit point computations on the main thread, offer narrower tables, and keep keyboard input responsive.

### REQ-016: Reference fixtures and evidence

Source: the idea (`08-testing-roadmap.md` M0 and "Numerical validation"); A1, A4

**User story:** As the maintainer, I want every accuracy claim tied to saved independent references, so that the app can show how it knows.

#### Acceptance criteria

1. THE SYSTEM SHALL store fixtures with inputs, original reference outputs, generator recipe, timestamp, versions, checksums, units, coordinate type, observer datum, frames, correction mode, thresholds and tolerance.
2. THE SYSTEM SHALL run all fixture tests locally and in CI without network.
3. THE SYSTEM SHALL include at least one independently reproduced Earth control case, one adversarial root case (grazing or closely spaced events), and held-out reference dates.
4. WHEN the fixture is for a multi-event or grazing case THE SYSTEM SHALL assert event topology before comparing event times.
5. THE SYSTEM SHALL compare intermediate vectors, not only formatted results.
6. THE SYSTEM SHALL record the chosen provider, versions and data licenses at the end of M0.

### REQ-017: Static build and publishing

Source: Q3; D4; the idea (`03-architecture.md`)

**User story:** As the maintainer, I want the app built and published by CI, so that the latest version is online without manual steps.

#### Acceptance criteria

1. THE SYSTEM SHALL build as a static site with prerendered route and locale entry points and require no server runtime, credential, geocoding service or live ephemeris.
2. WHEN a push reaches `master` THE SYSTEM SHALL build `edu/solar-year` in CI and publish it under `https://tbouska.github.io/playground/solar-year/`.
3. THE SYSTEM SHALL keep the existing `poker` site published unchanged.
4. THE SYSTEM SHALL load all scripts, fonts, datasets and media from the same origin.
5. WHEN the CI build fails THE SYSTEM SHALL NOT replace the published site.

### REQ-018: How we know disclosure

Source: the idea (`01-product-pedagogy.md` "Audience and promise")

**User story:** As a parent or teacher, I want to see the method and sources behind a result, so that I can inspect its assumptions and reproduce it.

#### Acceptance criteria

1. WHEN a result is shown THE SYSTEM SHALL offer an optional "How we know" disclosure that shows the model version, data version and sources used for it.
2. THE SYSTEM SHALL keep equations and method notes inside the disclosure, and SHALL show short prompts at the point of action.

## Non-functional requirements

- Determinism: the same scenario and model version give the same output. Source: `08-testing-roadmap.md`.
- Reproducibility: every result carries the input revision, model and data versions, coverage and provenance. Source: `07-data-contracts.md`.
- Maintainability: model, calendar and time logic stays separate from presentation, and presentation performs no independent solar-event calculation. Source: `03-architecture.md`.
- Extensibility: Earth is described by data (body profile, clock convention, horizon profile, sources) and read by the same solver and result contract that later bodies will use. Source: `03-architecture.md`.
- Print: tables print legibly in monochrome with units and source captions. Source: `06-design-system.md`.
- Visual: the app uses the package design tokens, Source Sans 3 and Baskervville, with licensed fonts bundled and a system fallback. Source: `06-design-system.md`.

## Risks

- Earth horizon and refraction assumptions keep rise/set agreement from reaching the 2-minute gate: impact h, likelihood m; mitigation: compare on matched conventions in M0 and report a measured value early; fallback: reopen Q7 and the gate.
- Reference data from USNO and Horizons is hard to align (conventions differ): impact m, likelihood m; mitigation: record conventions in each fixture; fallback: use a second reference for the same case.
- Scope is large for one spec (18 requirements, M0 and M1 together): impact m, likelihood h; mitigation: split when drafting design and tasks, keeping REQ IDs; fallback: split into M0 and M1 specs.
- The Pages workflow change breaks the `poker` site: impact m, likelihood l; mitigation: keep the copy step for existing sites and add the build as a separate step; fallback: revert the workflow.
- Czech wording of the proverb or the English sense translation is wrong: impact m, likelihood m; mitigation: mark it as candidate text until attested; fallback: ship the lesson as a science lesson only (REQ-009.6).
- Pages cannot set response headers, so the CSP and no-referrer policy depend on `<meta>` tags, which cannot cover every directive: impact l, likelihood h; mitigation: state the limit in the design; fallback: none needed for the first release.

## Out of scope

- Milestones M2, M3 and M4: calendar explorer, twilight and thermal modules, print and field logs, export and progress, other worlds, world builder and learner-authored sayings. Reason: Q1.
- Proverbs other than St Lucy. Reason: wording and history need attestation and review (A3).
- Fieldwork and World Lab content. Reason: Q4; they appear as "not in this release" pages.
- Real-device performance gates and NVDA/Firefox checks. Reason: Q5 and Q6.
- Terrain shadows, live weather, accounts, grades, social features, and user location requests. Reason: product boundary, `01-product-pedagogy.md`.
- Non-Earth bodies in the solver. Reason: M3.

## Unresolved questions

- Which Earth provider (an established JavaScript library or a custom one) passes the fixtures? Resolves when the design evaluates it against the M0 fixtures.
- What are the exact coordinates and civil zones of each preset? Resolves when the design lists the preset data with its source.
- Where does M0 end? Slices: M0 = REQ-002, REQ-016, REQ-017 and the route shell of REQ-010; M1 = the rest. Resolves when the task plan puts an M0 checkpoint first.
- Who reviews the Czech wording and the English sense translation before publication (A7)? Resolves when the developer names a reviewer or accepts developer-only review.
