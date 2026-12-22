# Sources

This register specifies which references to use for implementation, fixture generation and editorial review. A citation in this package establishes a definition, reference method or research lead. Each published result or historical claim also needs the evidence record defined in [Content and internationalization](05-content-i18n.md) and [Testing and delivery](08-testing-roadmap.md).

## Astronomy and numerical references

| Source | Use |
|---|---|
| [JPL Horizons system manual](https://ssd.jpl.nasa.gov/horizons/manual.html) and [Horizons API documentation](https://ssd-api.jpl.nasa.gov/doc/horizons.html) | Independent reference vectors and observer ephemerides. Record coordinate origin and type, longitude convention, time scales, correction mode, horizon and output cadence. Distinguish transit from maximum altitude. |
| [NAIF SPICE frames](https://naif.jpl.nasa.gov/pub/naif/toolkit_docs/C/req/frames.html), [PCK](https://naif.jpl.nasa.gov/pub/naif/toolkit_docs/C/req/pck.html), [SPK](https://naif.jpl.nasa.gov/pub/naif/toolkit_docs/C/req/spk.html) and [time subsystem](https://naif.jpl.nasa.gov/pub/naif/toolkit_docs/C/req/time.html) | Body-fixed frames, spin orientation, state vectors, parent relationships, time conversions and provenance for model packs. Actual kernels and coverage are selected per profile. |
| [USNO equation of time](https://aa.usno.navy.mil/faq/eqtime) | Sign convention, solar and mean time, longitude offsets and ordering of Earth winter solar events. |
| [USNO rise/set and twilight definitions](https://aa.usno.navy.mil/faq/RST_defs) and [USNO Solar System body event service](https://aa.usno.navy.mil/data/mrst) | Standard Earth horizon and twilight thresholds, visibility caveats and comparison data. Choose a method that can verify close or unlisted events independently. |
| [USNO data API](https://aa.usno.navy.mil/data/api.html) and [Julian Date guidance](https://aa.usno.navy.mil/faq/JD_formula.html) | Modern fixtures and calendar day-number checks within published scope. Use a valid independent algorithm for older comparison dates. |
| [NASA GISS Mars24 worked examples](https://www.giss.nasa.gov/tools/mars24/help/algorithm.html) | Mars clock, equation-of-time sign and seasonal convention. |
| [JPL physical parameters](https://ssd.jpl.nasa.gov/planets/phys_par.html) | Check what each planet’s numeric radius and rotation period mean. Pair with the body-specific frame and reference level. |
| [Astronomy Engine JavaScript reference](https://github.com/cosinekitty/astronomy/blob/master/source/js/README.md) | Candidate browser-native Earth provider. Qualify against project fixtures and pin an adopted version. Planetary observer geometry, coordinate frames and event topology require their own contracts and tests. |

## Other-world lesson references

- Mercury’s solar cycle and perihelion reversal are described in [NASA Mercury facts](https://science.nasa.gov/mercury/facts/).
- Retrograde Venus and the greenhouse explanation can be sourced from [NASA Venus facts](https://science.nasa.gov/venus/venus-facts/).
- For lunar rotation, near/far side and atmosphere context, see [NASA Moon facts](https://science.nasa.gov/moon/facts/).
- Use the rover image, its credit and dust-scattering caption from [NASA Sunset in Mars’ Gale Crater](https://science.nasa.gov/resource/sunset-in-mars-gale-crater/).
- Uranus’s extreme seasonal lighting and lack of a solid surface are described in [NASA Uranus facts](https://science.nasa.gov/uranus/facts/).
- Titan’s synchronous rotation and Saturn-system year are described in [NASA Titan facts](https://science.nasa.gov/saturn/moons/titan/facts/). Use NAIF orientation and state data for geometric fixtures.

## Cultural history and climate

- The entry on Czech proverbs provides scholarly context and paths to earlier attestations. It does not establish a provenance for every variant in the package. [Institute of Ethnology, Czech Academy of Sciences](https://www.eu.avcr.cz/export/sites/eu/.content/files/Narodopisna_encyklopedie/P.pdf#page=103).
- For regional adoption dates, begin with [VŠB–TUO historical chronology notes](https://www.hgf.vsb.cz/export/sites/hgf/544/.content/galerie-souboru/planka/dejiny_zememerictvi/DEJINY_Z_05_ZAKLADNI_VELICINY_STUDENTI.pdf#page=97) and verify the underlying edict or a scholarly chronology before publication.
- For a reproducible Earth climate example, use the national or Central Bohemian 1991–2020 monthly air temperature normal from ČHMÚ, described and published with regional metadata. Label it a regional average. Compare with a separately labeled modeled day-length curve. [ČHMÚ data and methods](https://www.chmi.cz/namerena-data/historicka-data/uzemni-teplota-a-srazky), [data files](https://opendata.chmi.cz/meteorology/products/regional_averages/temperature/), [data license guidance](https://www.chmi.cz/-/kde-najdu-otev%C5%99en%C3%A1-data-%C4%8Dhm%C3%BA-).

## Platform standards

- Civil offsets and transition data are versioned against [IANA tzdb](https://www.iana.org/time-zones).
- Accessibility criteria and conformance use [W3C WCAG 2.2](https://www.w3.org/TR/WCAG22/).
- Use [SvelteKit static deployment documentation](https://svelte.dev/docs/kit/adapter-static) and the [W3C Service Workers specification](https://www.w3.org/TR/service-workers/) for release and offline lifecycle design.
