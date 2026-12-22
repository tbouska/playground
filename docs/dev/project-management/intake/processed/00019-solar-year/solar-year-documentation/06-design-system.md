# Design system

## Visual direction

Use the structure of a printed field guide and the precision of a time chart. Put the reading prompt and actual data first. Use a warm paper surface, deep evergreen text and amber for sunlight. Reserve twilight colors for measured light bands and blue-green for actions. Earth and world scenes can use sourced photographs or restrained illustrations keyed to the lesson. Credit every asset and label reconstructed or illustrative scenes. The cover motif never reduces the contrast of controls or figures.

Use **Source Sans 3** for controls, reading and tabular figures and **Baskervville** for editorial headings. Bundle licensed fonts with Czech letters and a system fallback. Use tabular numerals for time readings, while maintaining consistent locale formatting.

## Tokens and use

The [JSON tokens](design/design-tokens.json) and [CSS custom properties](design/tokens.css) provide identical values. Radius 4 px is for input controls, and 12 px is for a grouped activity. Plots and tables use square edges and thin rules. Elevation is reserved for menus and dialogs. Readable content width is 68 characters. The spacing scale follows 4 px steps. Use the base text size of 16 px or larger and increase teaching prose to 20 px where the layout allows. Chart and source labels can use 14 px with sufficient contrast and an accessible expanded view.

| Element | Rules |
|---|---|
| Daylight | Amber fill, solid band and text label in legends. Dark ink on amber. |
| Twilight | Three discrete bands with different textures or boundary treatments. Pair colors with stable labels and accessible interval words. Use the separate twilight legend when valid. |
| Night | Deep green fill with sparse dot texture, distinguished from polar and unavailable states by interval labels. |
| Current selection | Explicit outline and labeled date/observer. Focus remains separately visible. |
| Real / What-if / Magnified | Plain text labels and consistent border/line styles. Use a dashed model comparison line and a distinct zero line in the delta plot. Keep numeric data with actual units. |
| Normal / unavailable / loading | Use visible status text for disabled capabilities and offline preparation. Preserve the plot area while updating. Provide reason and recovery where possible. |

## Layout and interaction

- Use an editorial heading, focused question and one main diagram before supporting views. On wide screens, align the experiment and supporting explanation in two columns. At narrow widths, stack them in reading order. Make controls collapsible with the current selections visible in the summary.
- At compact widths, a plot can scroll inside a labeled region if its time axis needs width. Keep the table, date stepper and detail summary usable without that scroll. Test at 320 CSS px and 400% zoom. Keep keyboard focus clear of any sticky bars.
- Use labeled native buttons, selects or sliders where possible. Give the date/time scrubbers editable values and prev/next buttons. Give all pointing actions 44 × 44 CSS px targets where practical and meet WCAG 2.2 minimum target requirements across the core UI. Dragging, hover and gestures have click and keyboard equivalents. Dialogs restore trigger focus and support Escape.
- Graph markers use one keyboard stop and arrow-key navigation, or an adjacent native control. Give the active point a short accessible label with date, observer, units and status. Expose a semantic data table with header associations, event lists and a textual summary. Build keyboard access without requiring entry to hundreds of rows.
- Respect reduced motion. Provide explicit Play and Pause. No automatic orbital playback on opening a lesson. Use brief transitions to show which selection moved. Update `aria-live="polite"` on committed meaningful changes, with a throttled status for ongoing interaction. For high-contrast and forced-colors users, keep shape, labels, solid outlines and table access intact.
- Use page landmarks, logical headings, skip links, language attributes for mixed Czech/English and sensible tab order. Label charts with scale, clock and model, and describe schematic distance or exposure where relevant. Require WCAG 2.2 AA, including text contrast 4.5:1 for normal text and 3:1 for large text and meaningful chart marks and focus where applicable. Use the darker boundary color on light band fills. [WCAG 2.2](https://www.w3.org/TR/WCAG22/).

## Key components

| Component | Use and defined states |
|---|---|
| Scenario bar | Edit date, time basis, world and observer. Handles valid, invalid, gap/fold, pending, restored and out-of-coverage values. |
| Evidence panel | Low-reading-load summary, numerical evidence, model provenance and sources. Accepts unknown or contested historical claims. |
| Day row | Segmented intervals and event markers, with one active row, hover preview, focus, multi-event, contact, continuous light/dark and unavailable states. |
| Model switch | Real and what-if choices with a reset and clearly scoped comparison. Preserve a clear focus indicator and show unsupported configurations. |
| Clock panel | Distinct name, value, units, scale and UTC offset where applicable. Warn about ambiguities where chosen. |
| Activity step | Prompt, input and optional hint. Progress is local. The next step is accessible whether or not a student types a prediction. |
| Result table | Search or page long series. A scoped caption gives body, place, calendar, clock and model. Prints legibly in monochrome with units and source captions. |
