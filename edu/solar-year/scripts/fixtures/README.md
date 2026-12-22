# Fixture generators

Each script here writes one file under `tests/fixtures/`. They need network access and run by hand,
once; `npm test` never calls them. Run from `edu/solar-year`:

| Script | Writes | Source |
|---|---|---|
| `usno-events.mjs` | `usno-events.json` | USNO rise/set API: rise, set, civil twilight, transit, per day and place |
| `usno-st-lucy.mjs` | `usno-st-lucy.json` | USNO rise/set API: every day from 1 December 2026 to 6 January 2027 at Pribram (the St Lucy window, REQ-003.9) |
| `horizons.mjs` | `horizons-sun.json` | JPL Horizons: geocentric apparent RA/Dec of date, and airless altitude and azimuth at the eleven presets |
| `usno-eot-seasons.mjs` | `usno-eot-seasons.json`, `synthetic-roots.json` | USNO seasons API (equinoxes and solstices, 2000-2050); equation of time from Horizons local apparent solar time (USNO has no API for it); the synthetic file needs no network |

Every fixture carries a header (source and version, recipe, time stamp, units, coordinate type, datum,
frames, correction mode, thresholds, tolerance) and a `checksum` of its `cases`. The reference values
stay as the source returned them. `tests/fixtures/schema.ts` checks the header and the checksum, and
`tests/unit/fixtures-schema.test.ts` runs that check on every file.

To refresh a fixture, run its script, read the diff, and commit the file with the new time stamp.
Never edit a fixture by hand: the checksum fails.
