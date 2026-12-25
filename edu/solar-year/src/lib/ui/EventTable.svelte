<script lang="ts">
	import type { RowClock } from '#lib/clock/civil.ts';
	import { formatOffset } from '#lib/clock/format.ts';
	import { t } from '#lib/content/i18n.ts';
	import { ui } from '#lib/content/lang.svelte.ts';
	import type { DayRow } from '#lib/model/rows.ts';
	import { clockOffset } from '#lib/scenario/selection.ts';
	import { change, COLUMNS, dayName, duration, eventName, eventsIn, rowNote, shift, sunTimes, timesIn, type SunTimes } from '#lib/ui/row-text.ts';

	/** `rows` is the page shown; `all` is the whole window, which the summary reads. `zero` holds the reference times. */
	let { rows, all, clock, zero, offset }: { rows: DayRow[]; all: DayRow[]; clock: RowClock; zero: SunTimes | null; offset: number } = $props();
	const shiftOf = (at: SunTimes | null, key: 'rise' | 'set') => (at && zero ? shift(ui.lang, at[key] - zero[key]) : '–');

	type Best = { row: DayRow; text: string } | null;
	/** The first row with the smallest (or largest) value; rows without a value take no part. */
	function best(value: (r: DayRow) => number | null, sign: 1 | -1, show: (r: DayRow) => string): Best {
		let found: DayRow | null = null;
		let at = Infinity;
		for (const row of all) {
			const v = value(row);
			if (v !== null && v * sign < at) {
				at = v * sign;
				found = row;
			}
		}
		return found ? { row: found, text: show(found) } : null;
	}
	/**
	 * Unrounded clock time after midnight of the row's sunrise or sunset: rounded minutes tie for days on end around the
	 * earliest sunset. A day whose light wraps past midnight takes no part.
	 */
	const timeOfDay = (r: DayRow, column: 'sunrise' | 'sunset') => {
		if (!sunTimes(r, 0)) return null;
		const at = eventsIn(r, column)[0].instantUtcMs;
		return (at + clockOffset(clock, at) * 60_000) % 86_400_000;
	};
	const daylight = (r: DayRow) => (r.intervals.length > 0 ? r.daylightS : null);

	const summary = $derived([
		['summary.shortest', best(daylight, 1, (r) => duration(ui.lang, r.daylightS))],
		['summary.longest', best(daylight, -1, (r) => duration(ui.lang, r.daylightS))],
		['summary.earliest-sunset', best((r) => timeOfDay(r, 'sunset'), 1, (r) => timesIn(r, 'sunset', clock))],
		['summary.latest-sunrise', best((r) => timeOfDay(r, 'sunrise'), -1, (r) => timesIn(r, 'sunrise', clock))]
	] as const);
</script>

{#if all.length > 1}
	<dl class="summary tabular-nums" data-testid="summary">
		{#each summary as [label, found] (label)}
			{#if found}
				<div>
					<dt>{t(ui.lang, label)}</dt>
					<dd>{found.text}, {dayName(ui.lang, found.row.label)}</dd>
				</div>
			{/if}
		{/each}
	</dl>
{/if}

<!-- Wider than a phone: it scrolls sideways, also from the keyboard. -->
<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<div class="scroll" data-testid="event-table" role="region" aria-label={t(ui.lang, 'table.label')} tabindex="0">
	<table>
		<caption>{t(ui.lang, 'table.caption', { clock: clock.kind === 'civil' ? clock.zoneId : formatOffset(clock.kind === 'fixed-offset' ? clock.offsetMinutes : 0) })}</caption>
		<thead>
			<tr>
				<th scope="col">{t(ui.lang, 'bar.date')}</th>
				{#each COLUMNS as column (column)}<th scope="col">{eventName(ui.lang, column)}</th>{/each}
				<th scope="col">{t(ui.lang, 'rows.daylight')}</th>
				<th scope="col">{t(ui.lang, 'rows.change')}</th>
				{#if zero}
					<th scope="col">{t(ui.lang, 'table.sunrise-shift')}</th>
					<th scope="col">{t(ui.lang, 'table.sunset-shift')}</th>
				{/if}
				<th scope="col">{t(ui.lang, 'table.note')}</th>
			</tr>
		</thead>
		<tbody>
			{#each rows as row (row.label)}
				<tr data-date={row.label}>
					<th scope="row">{dayName(ui.lang, row.label)}</th>
					{#each COLUMNS as column (column)}<td data-column={column}>{timesIn(row, column, clock)}</td>{/each}
					<td data-column="daylight">{duration(ui.lang, row.daylightS)}</td>
					<td data-column="change">{change(ui.lang, row.deltaDaylightS)}</td>
					{#if zero}
						{@const at = sunTimes(row, offset)}
						<td data-column="sunrise-shift">{shiftOf(at, 'rise')}</td>
						<td data-column="sunset-shift">{shiftOf(at, 'set')}</td>
					{/if}
					<td class="note">{rowNote(ui.lang, row, clock)}</td>
				</tr>
			{/each}
		</tbody>
	</table>
</div>

<style>
	.summary {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-4);
		margin: 0;
	}

	dd {
		margin: 0;
		font-weight: 600;
	}

	.scroll {
		overflow-x: auto;
	}

	table {
		border-collapse: collapse;
		white-space: nowrap;
	}

	/* At the start, where it shows before the table is scrolled. */
	caption {
		text-align: start;
	}

	th,
	td {
		padding: var(--space-1) var(--space-2);
		border-bottom: 1px solid var(--color-border);
		text-align: start;
	}

	.note {
		white-space: normal;
		min-width: 16rem;
	}
</style>
