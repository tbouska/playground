# The Solar Year – From Folk Wisdom to Other Worlds

**Sluneční rok – od pranostik k jiným planetám**

Product and engineering specification for `solar-year`, a bilingual educational SPA/PWA for learners aged 11+, parents and teachers. Czech is the first-launch language. Příbram, Czechia, is the first observer location. Both can change independently. Begin with a Czech seasonal saying, test it on Earth, then investigate the same phenomenon on another world.

## Read the package

| Document | What it specifies |
|---|---|
| [Product and pedagogy](01-product-pedagogy.md) | Learning goals, scope, teaching sequence, activities and outcomes |
| [UX flows](02-ux-flows.md) | Navigation, synchronized controls, daily daylight rows, lab and outdoor workflows |
| [Architecture](03-architecture.md) | Static app, computation and data boundaries, offline releases and local storage |
| [Scientific model](04-scientific-model.md) | Geometry, time, events, supported body frames and model assumptions |
| [Content and internationalization](05-content-i18n.md) | Czech/English parity, proverb catalog, sources and editorial verification |
| [Design system](06-design-system.md) | Visual language, layout, interaction, charts and accessibility |
| [Data contracts](07-data-contracts.md) | State, results, datasets, provenance and storage schemas |
| [Testing and delivery](08-testing-roadmap.md) | Ordered implementation and measurable acceptance criteria |
| [Sources](09-sources.md) | Scientific, historical and technical references |
| [Design tokens](design/design-tokens.json) and [CSS properties](design/tokens.css) | Starter token values in two formats |

**Status.** This is an implementation specification. Numerical tolerances, coverage windows and performance budgets are proposed release gates. The implementation and reference fixtures remain to be built. The proverb catalog contains candidate wording from the project discussion. Publication requires attestation and separate review of any historical explanation.

**Basis.** This package incorporates all five turns accessible from [Vysvětlení pranostiky](chatgpt-conversation://6b1ec7c2-e11c-83ed-b672-36fb8c05f1bb), plus the explicit requirements in the follow-up brief. The retrieved chat starts in the middle of the topic and has no older page. Requirements for the daily rows, offline use and edge cases are specified from the brief where earlier wording is unavailable.

**Implementation choices.** The proposed build uses SvelteKit, TypeScript, local browser storage, versioned reference data and a purely static deployment. It delivers Earth first and gates each additional world on independent validation. The app uses a clearly labeled standard horizon model, a separate what-if model, and a display-only magnifier. Exact limits are defined in the [scientific model](04-scientific-model.md) and [roadmap](08-testing-roadmap.md).
