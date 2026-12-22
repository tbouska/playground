# Architecture

## Deployment and runtime

Build a SvelteKit and TypeScript application deployed as a static site over HTTPS. Prerender the known route and locale entry points with `adapter-static`, then use client navigation and shared state. Serve these entries directly at their routes, including direct refresh. Store portable scenario state in a versioned URL fragment so normal hosting logs receive only the route. Serve scripts, fonts, datasets and lesson media from the same origin. The application requires no server runtime, credentials, geocoding service or live ephemeris. Publish content and model packs as build artifacts. [SvelteKit static adapter](https://svelte.dev/docs/kit/adapter-static).

```mermaid
flowchart LR
  UI["Calendar, charts, lab, fieldwork"] --> A["Validated actions"]
  A --> S["One scenario store"]
  S --> J["Job coordinator"]
  J --> W["Worker: geometry, events, time"]
  W --> V["Versioned result bundle"]
  V --> UI
  D["Body, orientation, time and content packs"] --> W
  D --> UI
  S <--> L["Local preferences and records"]
  P["Service worker"] --> D
```

| Boundary | Ownership and dependencies |
|---|---|
| Scenario and navigation | Validate actions; resolve body, model, observer and display policy together. Route changes consume the same scenario store. |
| Body registry | Provide stable IDs, parent relationships, frames, shape, clock, capabilities and references. Reject invalid or cyclic hierarchies at build time. |
| Position and orientation | Pure time/frame conversion, ephemeris and rotation providers. Return vectors, body-fixed transform and coverage. Compose parent motion in a common frame. |
| Observer and illumination | Build local horizon axes, solar direction, day/night geometry, shadows and optional occultation. Consume position and orientation, horizon and atmosphere policy. |
| Events and solar time | Find crossings, transits and extrema; compute phases, local solar time and intervals. Resolve blocks from explicit row boundaries. |
| Calendar and civil time | Convert labels and instant inputs. Own calendar cutovers, tzdb policy, gaps and folds. Remain independent of physical integration. |
| Content and activities | Load localized sources and structured scenario actions. Map lesson steps to shared actions. Local progress and fieldwork use versioned device storage. |
| Presentation | Format immutable results, draw views, project geometry, magnify deltas and expose accessible data. Perform zero independent solar-event calculations. |

### Computation and coherence

Main thread validates input and draws semantic HTML and SVG or canvas. The worker takes immutable, versioned requests. Generate a responsive instant snapshot and load date-window series on demand. Tag every result with the input revision and data versions. The coordinator stages a coherent result for the currently visible group, cancels or drops superseded tasks and never merges mismatched observer or model revisions. Update the selection immediately, then label the prior result as updating until the visible group receives its new result.

Key caches on the inputs that change a result, including models, coordinates, frame, time range and threshold configuration. Include the calendar and clock boundary policy for day buckets. Keep language, units and magnification outside geometry keys. Bound memory, subdivide long jobs, and lazy-load higher-detail media. If a browser cannot use the worker, limit point computations on the main thread and offer tables of narrower ranges. Keep keyboards and navigation responsive during both paths.

**Model provider decision.** Use an offline Earth Sun-vector provider behind the final common interfaces. Evaluate an established JavaScript library against the reference fixtures before adopting it. Extend through a provider that reads bounded, versioned vector/rotation packs for other real bodies. Build packs from approved SPICE or equivalent source data offline in the build toolchain, with a reproducible manifest, checksums and interpolation tests. Keep Kepler and simple-spin calculations in the teaching provider. Use the same observer and event solver downstream, so adding a new body requires a manifest, capability profile and validation rather than another chart stack. See the [scientific model](04-scientific-model.md) and [sources](09-sources.md).

## Offline and persistence

- Precache the route shells, manifest and icons, JS/CSS, core fonts, both language packs, published core lesson assets and the data for every body advertised as available offline in that release. Initial preparation requires a visit with connectivity. Show **Ready offline** only once required assets validate and an active worker controls the app. **Prepare offline** shows progress and allows retry. Installation is optional and browser-dependent.
- Pin a coherent build manifest to each active release. Download and validate a new cache before offering activation. Keep current open tabs on their own version. Apply updates on deliberate reload or safe idle transition, retaining saved data through migrations. A failed update keeps the prior complete release. Remove obsolete caches after active clients have switched. Incomplete downloads and browser eviction return the user to a clear preparation state.
- IndexedDB stores learner records and saved scenarios. Use transactional writes, schema migrations and bounded import validation. A small versioned preferences record stores language and display choices. On storage failure, keep the current activity in memory and make export available. Deleting preferences or saved content clears only the scope named in the control. Explain that browser storage can be cleared or evicted.
- The first-load site makes only same-origin requests. No advertising, analytics, cross-site content fetch, automatic location or third-party fonts. External citations open only on interaction and do not receive scenario fragments as referrers. Set a restrictive Content Security Policy appropriate to the final bundle and a no-referrer policy. Treat imported JSON, note text and content markup as untrusted. Render plain text or an allowlisted precompiled subset. Reject unsupported payloads without altering existing records.

## Design decisions and risks

| Decision | Consequence and release check |
|---|---|
| Static assets over runtime astronomy APIs | Data ships with the release and can be verified offline. Select ranges and compression from measured pack sizes. |
| Shared event solver over body-specific screen formulas | Mercury, polar and civil-boundary cases use one result contract. Prove the solver can find close events before enabling a world. |
| SVG and semantic tables for core visuals | Accessible text and good print output. Use canvas for optional dense rendering only with a parallel summary and controls. |
| Separate dated packs from historical calendar conversion | Old dates remain usable in the calendar explorer. Real sky outputs appear only when the time standards and model coverage justify them. |
| Release per validated feature/body | Unsupported capabilities remain discoverable as explained lesson context. A pack gains an accuracy label only when the independent checks pass. |
