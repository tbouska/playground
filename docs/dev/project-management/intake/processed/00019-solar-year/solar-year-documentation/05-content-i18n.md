# Content and internationalization

## Czech and English are first-class

Use `cs-CZ` and `en-GB` formatting as proposed defaults. UI locale, time zone, measurement units and the date calendar are independent settings. First launch selects Czech and the Příbram preset. The visible selector reads **Čeština / English**, switches immediately, sets the document language, preserves route and experiment state and announces the new screen title. Save preference locally. Shared lesson links carry a language only when chosen explicitly.

1. Store UI messages with stable IDs and named variables. Use ICU plural/select rules through a bundled formatter. Avoid assembling fragments or embedding markup where word order can vary. Localize errors, empty states, optional instructions, chart labels, screen-reader announcements, printouts, installation help and safety text. Preserve English source links and original titles where they are source metadata.
2. Keep content in paired records with one ID and locale-specific title, summary, questions, hints, lesson text, media alternatives, captions, descriptions and explanation. Keep physical parameters, sources, scenario actions and provenance in common metadata. Validate both locales and placeholder parity at build time. Block publication of incomplete core lessons. If an optional localized detail is missing, show a localized indication and identify the original language on the fallback.
3. Format numbers, units, weekdays and dates with a pinned or tested Intl baseline. Accept Czech decimal comma and unambiguous English numeric input, validate it, and give local examples. Store or export canonical data with numeric values, explicit units, UTC and calendar metadata. Provide locale-aware human-readable print views. Use 24-hour time by default in both languages and identify when a value is a local-world clock reading.
4. Keep original Czech verse visible in English mode with `lang="cs"` and give a reviewed English sense translation, marked as such. Explain feast names and cultural terms when required. Search both indexed variants and diacritic-folded forms while preserving original spelling in the result. Check Czech glyphs, plural forms, wrapping and at least 30% label growth. Source excerpts carry their own language metadata.
5. Precache editorial content, fonts and safety instructions in both languages. Switching locale with the network disabled must keep the focus, values and dates intact. Preserve UI-reading order and keyboard shortcuts.

| English | Czech |
|---|---|
| Proverb calendar | Kalendář pranostik |
| Light & Time | Světlo a čas |
| World Lab | Laboratoř světů |
| Fieldwork | Pozorování venku |
| True solar noon | Pravé sluneční poledne |
| Apparent solar time | Pravý sluneční čas |
| Local mean solar time | Místní střední sluneční čas |
| Civil time / daylight saving time | Občanský čas / letní čas |
| Equation of time | Časová rovnice |
| Analemma | Analema |
| Astronomical twilight | Astronomický soumrak |
| Real-world model / What-if world | Model skutečného světa / Hypotetický svět |
| Actual times / Magnified shifts | Skutečné časy / Zvětšené posuny |
| Ready offline | Připraveno k použití offline |

## Candidate proverb catalog

These strings come from the project discussion. Treat spelling, longer variants, associations and dates as candidate editorial records until verified. Every experiment can remain available as a science lesson if a wording or history claim is still unresolved.

| ID and modern classroom anchor | Candidate Czech text | Investigation |
|---|---|---|
| `st-lucy`, 13 Dec | Svatá Lucie noci upije, ale dne nepřidá. | Separate sunset shift, daylight duration and the noon curve. Check whether each historical explanation has evidence. |
| `christmas`, 24–25 Dec | Na Štědrý den o vlas, na Boží narození o bleší převalení. | Compare tiny day-to-day changes around the winter solstice. |
| `new-year`, 1 Jan | Na Nový rok o slepičí krok. | State the baseline, such as 25 Dec, and measure accumulated minutes. |
| `epiphany`, 6 Jan | Na Tři krále o krok dále. | Compare daily rates and cumulative changes with the previous lesson. |
| `candlemas`, 2 Feb | Na Hromnice o hodinu více. | Test multiple explicit baselines, including winter solstice and 25 Dec. Use one baseline for site comparisons. Treat “one hour” as a claim to test. |
| `st-gregory`, 12 Mar | Na svatého Řehoře den s nocí v jedné míře. | Check historical feast calendar, calendar conversion, equinox and equal daylight separately. |
| `st-john-night`, 24 Jun | Na svatého Jána noc nebývá žádná. | Identify the darkness threshold, latitude and date window, including the preceding evening if the source calls for it. |
| `st-john-heat`, 24 Jun | Od svatého Jana Křtitele běží slunce již k zimě a léto k horku. | Compare changing daylight and a cited temperature cycle. Test a heat-storage explanation. |

## Publication workflow

1. **Attest wording.** Find a historical print source, archive facsimile or academically edited collection. Record edition, item/page or archival locator, place, earliest attestation found and access date. Record the exact variant, punctuation policy and rights. Distinguish a modern paraphrase. A general folklore encyclopedia provides context and leads for further research. [Czech Academy of Sciences ethnographic encyclopedia](https://www.eu.avcr.cz/export/sites/eu/.content/files/Narodopisna_encyklopedie/P.pdf#page=103).
2. **Verify date separately.** Record the feast calendar, region, year or span, whether the feast was fixed or moved, and documentary evidence. Cross-check regional reform dates with historical sources. For example, the documented Bohemian jump from 6 to 17 January 1584 can be a region-specific conversion fixture once its source and calendar policy are reviewed. Keep omitted dates invalid in that historical view and valid where a proleptic calendar defines them. [VŠB–TUO historical chronology notes](https://www.hgf.vsb.cz/export/sites/hgf/544/.content/galerie-souboru/planka/dejiny_zememerictvi/DEJINY_Z_05_ZAKLADNI_VELICINY_STUDENTI.pdf#page=97).
3. **Test the physical claim.** Define year, site, baseline, clock, horizon and comparison window. Save an evidence record with citations, model revision and expected result. Distinguish matching, approximate, context-dependent and inconsistent behavior. A modern match alone leaves historical origin open.
4. **Review historical explanation.** Tag claims as documented, plausible or unresolved and attach evidence to each claim. Calendar drift, reform, feast movement and equation-of-time effects can each be assessed independently. Avoid attributing the wording to a calendar reform or an observed astronomical effect on the basis of date correlation.
5. **Review and ship.** Have a Czech-language content reviewer and an astronomy reviewer sign their own claims. Check English sense, reading level, source availability, licenses and media attribution. Store enough citation metadata to identify every source offline. Publish personal sayings separately as learner notes linked to a model result.

Climate records need a station or grid cell, location, period, aggregation, data rights, missing-value policy and version. Include a short plain-language summary of what each series measures. Flag edited or artistic illustrations directly in their captions. See [Sources](09-sources.md).
