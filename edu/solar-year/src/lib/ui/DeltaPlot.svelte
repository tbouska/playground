<script lang="ts">
	import { t } from '#lib/content/i18n.ts';
	import { ui } from '#lib/content/lang.svelte.ts';
	import type { DayRow } from '#lib/model/rows.ts';
	import { loadPrefs } from '#lib/storage/prefs.ts';
	import { dayName, referenceRow, sunTimes } from '#lib/ui/row-text.ts';
	import type { Session } from '#lib/ui/session.svelte.ts';

	/** `rows` is the page shown and `all` the whole window; `axisMs` is the width of the strips above, so the two align. */
	let { session, rows, all, axisMs }: { session: Session; rows: DayRow[]; all: DayRow[]; axisMs: number } = $props();

	/** Height of one row and width of the drawing, in SVG units. The height is also the row height in pixels. */
	const ROW = 16;
	const WIDTH = 1000;

	const store = $derived(session.store);
	const k = $derived(store.view.magnifyK);
	const reference = $derived(referenceRow(all, store.view.baselineDate));
	const offset = $derived(reference?.utcOffsetsMin[0] ?? 0);
	const zero = $derived(reference ? sunTimes(reference, offset) : null);
	const times = $derived(rows.map((r) => sunTimes(r, offset)));
	const x = (ms: number) => (ms / axisMs) * WIDTH;

	/** One series: its points, its unbroken runs, and whether a point fell outside the drawing. */
	function series(key: 'rise' | 'set') {
		const runs: string[][] = [[]];
		const points: { label: string; x: number; y: number }[] = [];
		let clipped = false;
		rows.forEach((row, i) => {
			const at = times[i];
			const px = at && zero ? x(zero[key] + k * (at[key] - zero[key])) : null;
			if (px === null || px < 0 || px > WIDTH) {
				clipped ||= px !== null;
				runs.push([]);
				return;
			}
			const y = i * ROW + ROW / 2;
			points.push({ label: row.label, x: px, y });
			runs[runs.length - 1].push(`${px},${y}`);
		});
		return { key, points, runs: runs.filter((r) => r.length > 1), clipped };
	}
	const drawn = $derived([series('rise'), series('set')]);

	function magnify(on: boolean) {
		const preferred = loadPrefs().magnify;
		store.dispatch({ type: 'set-magnify', k: on ? (preferred > 1 ? preferred : 10) : 1 });
	}
</script>

<section class="plot" aria-labelledby="delta-title">
	<h2 id="delta-title">{t(ui.lang, 'delta.title')}</h2>
	{#if !zero}
		<p>{t(ui.lang, 'delta.unsupported')}</p>
	{/if}
	<div class="controls">
		{#if zero}
			<label class="check">
				<input type="checkbox" checked={k > 1} onchange={(e) => magnify(e.currentTarget.checked)} />
				{t(ui.lang, 'term.magnified-shifts')}
			</label>
		{/if}
		<div class="field">
			<label for="delta-reference">{t(ui.lang, 'delta.reference')}</label>
			<select id="delta-reference" value={reference?.label} onchange={(e) => store.dispatch({ type: 'set-baseline', date: e.currentTarget.value })}>
				{#each all as row (row.label)}<option value={row.label}>{dayName(ui.lang, row.label)}</option>{/each}
			</select>
		</div>
	</div>

	{#if zero}
		<p data-testid="scale"><strong>{t(ui.lang, 'delta.scale', { k })}</strong> {t(ui.lang, 'delta.help')}</p>
		<div class="chart">
			<div class="dates tabular-nums" aria-hidden="true">
				{#each rows as row (row.label)}<span style:height="{ROW}px">{row.label.slice(5)}</span>{/each}
			</div>
			<svg viewBox="0 0 {WIDTH} {rows.length * ROW}" height={rows.length * ROW} preserveAspectRatio="none" role="img" aria-label={t(ui.lang, 'delta.image')}>
				{#each drawn as s (s.key)}
					<line class="zero" data-zero={s.key} x1={x(zero[s.key])} x2={x(zero[s.key])} y1="0" y2={rows.length * ROW} />
					{#each s.runs as run, i (i)}<polyline class="run {s.key}" data-series={s.key} points={run.join(' ')} />{/each}
					{#each s.points as p (p.label)}
						<line class="point" data-point={s.key} data-date={p.label} data-x={p.x} x1={p.x} x2={p.x} y1={p.y - 4} y2={p.y + 4} />
					{/each}
				{/each}
			</svg>
		</div>
		<p>{t(ui.lang, 'delta.legend')}</p>
		{#if drawn.some((s) => s.clipped)}<p>{t(ui.lang, 'delta.clipped')}</p>{/if}
	{/if}
</section>

<style>
	.controls {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-4);
		align-items: end;
	}

	.field {
		display: grid;
		gap: var(--space-1);
	}

	.check {
		display: flex;
		gap: var(--space-2);
		align-items: center;
		min-height: var(--size-target);
	}

	select {
		min-height: var(--size-target);
		font: inherit;
	}

	input[type='checkbox'] {
		width: 1.25rem;
		height: 1.25rem;
	}

	/* The same columns as the day strips, so a place on the plot is the same place on the strip above. */
	.chart {
		display: grid;
		grid-template-columns: 11rem 1fr;
		gap: var(--space-2);
	}

	.dates {
		display: flex;
		flex-direction: column;
		font-size: 0.75rem;
		line-height: 1;
	}

	.dates span {
		display: flex;
		align-items: center;
	}

	svg {
		width: 100%;
		border: 1px solid var(--color-chart-boundary);
	}

	line,
	polyline {
		fill: none;
		vector-effect: non-scaling-stroke;
	}

	.zero {
		stroke: var(--color-warning);
		stroke-width: 2;
	}

	.run {
		stroke: var(--color-text);
		stroke-width: 1;
	}

	.run.set {
		stroke-dasharray: 4 3;
	}

	.point {
		stroke: var(--color-text);
		stroke-width: 3;
	}

	@media (max-width: 30rem) {
		.chart {
			grid-template-columns: 1fr;
		}

		.dates {
			display: none;
		}
	}
</style>
