# Data contracts

These are domain contracts for implementation. Use runtime schemas at URL, file, content pack and worker boundaries. Store SI units unless the field names say otherwise. Use integer UTC epoch milliseconds for supported modern instants. Use tagged scale and units in provider time inputs. Use decimal degrees for human geographic input and radians inside geometry. Use stable IDs across locales.

## Shared state

```ts
type Observer = { kind: 'preset', siteId: string }
  | { kind: 'custom', bodyId: string, latitudeDeg: number,
      longitudeEastDeg: number, datumId: string, heightM: number,
      poleMeridianEastDeg?: number }

type Physics = { kind: 'real', bodyId: string, profileId: string }
  | { kind: 'teaching', worldId: string, baselineBodyId?: string,
      parameters: WorldParameters }

type Clock = { kind: 'civil', zoneId: string }
  | { kind: 'fixed-offset', offsetMinutes: number }
  | { kind: 'local-mean-solar', conventionId: string }
  | { kind: 'apparent-solar', conventionId: string }
  | { kind: 'earth-utc' }

type CalendarView = { kind: 'proleptic-gregorian' | 'proleptic-julian' }
  | { kind: 'regional-reform', profileId: string }
  | { kind: 'world-cycle', conventionId: string }

type Scenario = {
  schemaVersion: 1
  instantUtcMs: number
  observer: Observer
  physics: Physics
  clock: Clock
  calendar: CalendarView
  layerProfileId: string
}
```

- A preset resolves into a versioned observer and body. A custom observer’s body and datum must match the effective world in `physics`. Normalize longitude to [−180°, 180°), validate latitude [−90°, 90°] and require valid height/frame coverage. Use the pole meridian when a fixed local horizontal reference is needed. The named-zone clock applies to Earth and may be shown separately in Earth-reference context in World Lab.
- Store locale, selected interval, comparison scenarios, clock demonstration offset, magnification and active panel as separate presentation state. The apparent-solar clock can be the primary readout, while row boundaries use a separate chosen monotonic or calendar basis. A calendar-only session can hold a historical day without a valid model instant.
- Represent a day/period by start and exclusive end, both expressed as instants for event computation. Keep the date/phase label and time basis in the result. If a day label is skipped, represent it as a status with an explanation and no interval. For real data, reject out-of-coverage intervals or return explicit partial coverage with its endpoints.
- The snapshot and all windows carry an input revision. A scenario link carries schema version, stable profile IDs and the scenario parameters necessary to replay. Preserve model/data version for reproducibility. If the exact data version is unavailable, show the version difference before opening current results. A bookmark can pin the selected lesson step by ID.

## Shipped entities

| Entity | Required fields and validation |
|---|---|
| `BodyProfile` | ID, NAIF IDs where applicable, parent/relative-state origin, physical class, localized name keys, inertial and body-fixed frame IDs, datum/ellipsoid, longitude convention, orientation provider, mean-solar clock convention or unavailability reason, horizon/atmosphere profiles, source IDs, time ranges, capability flags and defaults. Every provider relationship resolves. |
| `ObserverPreset` | ID, body, datum, east longitude and latitude, height or declared reference-level ID, optional pole reference meridian, supported civil zone if terrestrial, and source. Mark approximate city centers. |
| `ModelPack` | Build and model version, format, checksums, target and origin IDs, source list, frame and time scales, coverage intervals, interpolation and sample cadence, permitted extrapolation policy, declared numerical accuracy and matching fixture suite. Default coverage excludes extrapolation. |
| `WorldParameters` | Fixed epoch and phase convention, tilt, eccentricity, spin magnitude and direction, orbital period, orbit orientation/phase, and optional declared central mass/radius. Proposed controls are tilt 0–90°, eccentricity 0–0.85, spin period 4–200 Earth hours and year 20–1000 Earth days, with additional named wide-range teaching presets if needed. Map signed spin and tilt centrally. Exact synchronization may need a ratio-based preset. |
| `HorizonProfile` | Datum, threshold definitions, light-band order, solar limb and refraction policy, terrain/obstruction policy, occultation capability and references. Reference-level rules are explicit. |
| `ClockConvention` | ID, source, phase zero/epoch, direction convention, mean cycle period or supported transform, formatting units, valid interval and phase ambiguity policy. |
| `CalendarProfile` | ID, region, last Julian and first Gregorian labels when applicable, compatible absolute day numbers, historical scope, locality and sources. Maintain separate year-numbering and date-validity rules. |
| `Source` / `Claim` | Citation ID, title, author or institution, edition/date, locator, URL, license and access date. A claim stores type, statement keys, evidence IDs, review status, scope and reviewer/date. |
| `Proverb` / `Lesson` | ID, localized record keys, attested variants with source and language, feast/date anchor with calendar and region, claim IDs, curriculum links, step/action manifest, targets and scenario references. Publish only supported lesson actions. |
| `ClimateSeries` | Series and source ID, geography, time domain and aggregation, units, missing-value code, observations, normalization period and license. Chart observations carry their source classification separately from computed curves. |

## Results and records

A `ResultBundle` contains `inputRevision`, scenario fingerprint, model and data versions, coverage, provenance, validity flags, instant snapshot and requested windows. A snapshot holds solar vectors, altitude/azimuth with null reason, declination/hour angle, local phases/clock metadata, shadow result, Sun distance and display capability. Each `DayRow` holds the resolved boundary policy and intervals for daylight, darkness and applicable twilight bands. The intervals are non-overlapping and cover the valid portion of the row. The row also stores actual elapsed daylight, sorted event IDs and an explicit coverage/status object. Values shown as hours and minutes derive from elapsed seconds.

Each event stores `id`, event category, `instantUtcMs` or an uncertainty interval where contact timing is unresolved, `direction` (ascending, descending, stationary or undetermined), threshold/frame or meridian convention, order and quality flags. Categories include threshold crossings or touches, upper/lower transit and maximum/minimum altitude. Attach the threshold role to crossing records so Earth upper limb, geometric center and twilight remain distinct. A timestamp can hold multiple categories. An empty event list carries the reason and interval state separately. The solver precision, expected model error and display rounding are separate fields.

- **Field log:** ID, title, scenario reference or snapshot, gnomon height with unit, UTC instants and recorded clock offsets, shadow lengths or directions, missing readings with reasons, weather notes, optional uncertainty and local timestamps. Compare using the model/profile under which the experiment was saved. Retain the original observations across profile upgrades.
- **Learner saying:** ID, body or teaching preset, scenario snapshot, observation/claim, authored verse, language, IDs of linked lesson or outputs, created and modified timestamps. Render all text safely.
- **Persistence:** Separate `preferences`, `bookmarks`, `fieldLogs`, `lessonProgress` and `learnerSayings` stores. Version export envelopes, record explicit units and clock context, and validate before a single transactional import. Preview imported scope and handle duplicate IDs by copying or explicit replacement. Apply separate export formats for portable data vs human-readable tables. Preserve unknown supported review statuses only through explicit schema migrations.
