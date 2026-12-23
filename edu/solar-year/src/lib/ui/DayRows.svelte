<script lang="ts">
	import { dateAfter, type RowClock } from '#lib/clock/civil.ts';
	import { t } from '#lib/content/i18n.ts';
	import { ui } from '#lib/content/lang.svelte.ts';
	import type { Band, DayRow } from '#lib/model/rows.ts';
	import { onDate, selectInstant, wallAt } from '#lib/scenario/selection.ts';
	import { change, columnOf, COLUMNS, dayName, duration, eventName, eventsIn, rowNote } from '#lib/ui/row-text.ts';
	import type { Session } from '#lib/ui/session.svelte.ts';

	/** `axisMs` is the elapsed time the full width stands for, the same for every strip and for the plot. */
	let { session, rows, clock, axisMs }: { session: Session; rows: DayRow[]; clock: RowClock; axisMs: number } = $props();

	const BANDS: Band[] = ['daylight', 'civil', 'nautical', 'astronomical', 'night'];
	const store = $derived(session.store);
	const selected = $derived(wallAt(clock, store.scenario.instantUtcMs).date);
	let focused = $state<string | null>(null);
	/** The focused row, else the selected day, else the first: it holds the one tab stop and the details. */
	const current = $derived(rows.find((r) => r.label === focused) ?? rows.find((r) => r.label === selected) ?? rows[0]);
	let list = $state<HTMLElement>();

	const percent = (ms: number) => (ms / axisMs) * 100;
	const pick = (label: string) => selectInstant(store, onDate(clock, store.scenario.instantUtcMs, label));

	function onkeydown(e: KeyboardEvent, i: number) {
		const to = e.key === 'ArrowDown' ? i + 1 : e.key === 'ArrowUp' ? i - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? rows.length - 1 : null;
		if (to === null) return;
		e.preventDefault();
		list?.querySelectorAll<HTMLButtonElement>('.day')[Math.min(Math.max(to, 0), rows.length - 1)]?.focus();
	}

	function show(kind: 'week' | 'lesson' | 'year') {
		const [year, month, day] = selected.split('-').map(Number);
		if (kind === 'week') return store.dispatch({ type: 'set-window', fromDate: selected, days: 7 });
		// The St Lucy window runs 1 December to 6 January, so early January belongs to the year before.
		if (kind === 'lesson') return store.dispatch({ type: 'set-window', fromDate: `${month === 1 && day <= 6 ? year - 1 : year}-12-01`, days: 37 });
		const days = dateAfter(`${year}-01-01`, 365).label.startsWith(`${year}-`) ? 366 : 365;
		return store.dispatch({ type: 'set-window', fromDate: `${year}-01-01`, days });
	}
</script>

<div class="windows" role="group" aria-label={t(ui.lang, 'rows.window')}>
	<button type="button" onclick={() => show('week')}>{t(ui.lang, 'rows.week')}</button>
	<button type="button" onclick={() => show('lesson')}>{t(ui.lang, 'rows.lesson')}</button>
	<button type="button" onclick={() => show('year')}>{t(ui.lang, 'rows.year')}</button>
</div>

<ul class="legend" aria-label={t(ui.lang, 'rows.legend')}>
	{#each BANDS as band (band)}<li><span class="swatch {band}" aria-hidden="true"></span>{t(ui.lang, `band.${band}`)}</li>{/each}
</ul>

<p id="rows-help">{t(ui.lang, 'rows.help')}</p>
<div class="rows" bind:this={list}>
	{#each rows as row, i (row.label)}
		<div class="line" data-date={row.label}>
			<button type="button" class="day tabular-nums" aria-describedby="rows-help" aria-current={row.label === selected ? 'date' : undefined}
				tabindex={row === current ? 0 : -1} onfocus={() => (focused = row.label)} onclick={() => pick(row.label)} onkeydown={(e) => onkeydown(e, i)}>
				{dayName(ui.lang, row.label)}
			</button>
			<div class="strip">
				{#each row.intervals as interval (interval.startMs)}
					<span class="band {interval.band}" style:left="{percent(interval.startMs - row.startMs)}%" style:width="{percent(interval.endMs - interval.startMs)}%"></span>
				{/each}
				{#each row.events as e (e.id)}
					{@const column = columnOf(e)}
					{#if column}
						<!-- A pointer shortcut; the same times are buttons in the details below. -->
						<button type="button" class="marker" tabindex="-1" aria-hidden="true" class:on={e.instantUtcMs === store.scenario.instantUtcMs}
							title="{eventName(ui.lang, column)} {wallAt(clock, e.instantUtcMs).time}" style:left="{percent(e.instantUtcMs - row.startMs)}%"
							onclick={() => selectInstant(store, e.instantUtcMs)}></button>
					{/if}
				{/each}
			</div>
		</div>
		{#if row.elapsedS !== 86_400}<p class="note">{rowNote(ui.lang, row, clock)}</p>{/if}
	{/each}
</div>

{#if current}
	<section class="details tabular-nums" aria-label={t(ui.lang, 'rows.details')} data-testid="row-details">
		<h3>{dayName(ui.lang, current.label)}</h3>
		<div class="times">
			{#each COLUMNS as column (column)}
				{#each eventsIn(current, column) as e (e.id)}
					<button type="button" onclick={() => selectInstant(store, e.instantUtcMs)}>{eventName(ui.lang, column)} {wallAt(clock, e.instantUtcMs).time}</button>
				{/each}
			{/each}
		</div>
		<p>{t(ui.lang, 'rows.daylight')}: {duration(ui.lang, current.daylightS)}</p>
		<p>{t(ui.lang, 'rows.change')}: {change(ui.lang, current.deltaDaylightS)}</p>
		{#if rowNote(ui.lang, current, clock)}<p>{rowNote(ui.lang, current, clock)}</p>{/if}
	</section>
{/if}

<style>
	.windows,
	.times,
	.legend {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}

	.legend {
		margin: 0;
		padding: 0;
		list-style: none;
		gap: var(--space-4);
	}

	.legend li {
		display: flex;
		gap: var(--space-1);
		align-items: center;
	}

	button {
		min-height: var(--size-target);
		font: inherit;
		cursor: pointer;
	}

	.line {
		display: grid;
		grid-template-columns: 11rem 1fr;
		gap: var(--space-2);
		align-items: center;
	}

	.day {
		min-height: 2rem;
		text-align: start;
	}

	.day[aria-current] {
		font-weight: 600;
	}

	.strip {
		position: relative;
		height: 1.5rem;
		border: 1px solid var(--color-chart-boundary);
	}

	.band {
		position: absolute;
		top: 0;
		bottom: 0;
	}

	.swatch {
		width: 1.5rem;
		height: 1rem;
		border: 1px solid var(--color-chart-boundary);
	}

	/* Each band has its own texture besides its colour. */
	.daylight { background: var(--color-daylight); }
	.civil { background: repeating-linear-gradient(45deg, var(--color-twilight-civil) 0 4px, var(--color-surface) 4px 6px); }
	.nautical { background: repeating-linear-gradient(-45deg, var(--color-twilight-nautical) 0 4px, var(--color-surface) 4px 6px); }
	.astronomical { background: repeating-linear-gradient(90deg, var(--color-twilight-astronomical) 0 3px, var(--color-surface) 3px 4px); }
	.night { background: var(--color-night); }

	.marker {
		position: absolute;
		top: 0;
		bottom: 0;
		width: 7px;
		min-height: 0;
		padding: 0;
		border: 0;
		background: linear-gradient(90deg, transparent 2px, var(--color-chart-boundary) 2px 5px, transparent 5px);
		transform: translateX(-50%);
	}

	.marker.on {
		background: var(--color-action);
		outline: 2px solid var(--color-surface);
	}

	.note {
		margin: 0;
		font-size: var(--text-label);
	}

	@media (max-width: 30rem) {
		.line {
			grid-template-columns: 1fr;
		}
	}
</style>
