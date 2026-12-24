<script lang="ts">
	import { formatDate, formatNumber, formatOffset, formatTime } from '#lib/clock/format.ts';
	import { t } from '#lib/content/i18n.ts';
	import { ui } from '#lib/content/lang.svelte.ts';
	import type { NoonPoint } from '#lib/model/noon.ts';
	import { clockOffset, toMinute, wallAt } from '#lib/scenario/selection.ts';
	import type { Session } from '#lib/ui/session.svelte.ts';
	import type { ClockReadout } from '#lib/worker/protocol.ts';

	let { session }: { session: Session } = $props();
	const snapshot = $derived(session.bundle('snapshot:main')?.snapshot);
	const annual = $derived(session.bundle('annual:main')?.annual);
	const rowClock = $derived(session.bundle('annual:main')?.rowClock ?? session.store.view.rowClock);

	/** For this visit only: it moves clock labels, never the instant or the sky (REQ-005.7). */
	let whatIf = $state(false);

	const name = (c: ClockReadout) =>
		c.clock === 'civil' ? t(ui.lang, 'noon.civil', { zone: c.zoneId ?? '' })
		: c.clock === 'fixed-offset' ? t(ui.lang, 'clock.fixed', { offset: formatOffset(c.utcOffsetMin) })
		: c.clock === 'earth-utc' ? t(ui.lang, 'clock.earth-utc')
		: t(ui.lang, c.clock === 'local-mean-solar' ? 'term.local-mean-solar-time' : 'term.apparent-solar-time');
	const reading = (localMs: number) => `${formatDate(ui.lang, toMinute(localMs))}, ${formatTime(ui.lang, toMinute(localMs))}`;
	const atClock = (ms: number) => `${wallAt(rowClock, ms).time} (${formatOffset(clockOffset(rowClock, ms))})`;
	const hhmm = (minutes: number | null) => (minutes === null ? '–' : formatTime(ui.lang, Math.round(minutes) * 60_000));
	const degrees = (x: number) => formatNumber(ui.lang, x, 1);

	const WIDTH = 720;
	const HEIGHT = 240;
	const LEFT = 52;
	const failure = $derived(session.error('annual:main'));
	/** A clock far from the place reads noon around midnight: each line is kept in one piece across it. */
	function unwrap(points: NoonPoint[]): NoonPoint[] {
		const first = points.find((p) => p.clockMinutes !== null)?.clockMinutes ?? 0;
		return points.map((p) => ({ ...p, clockMinutes: p.clockMinutes === null ? null : first + ((((p.clockMinutes - first + 720) % 1440) + 1440) % 1440) - 720 }));
	}
	const curves = $derived(
		annual && { civil: unwrap(annual.curves.civil), standard: unwrap(annual.curves.standard), meanSolar: unwrap(annual.curves.meanSolar) }
	);
	const shifted = $derived<NoonPoint[]>(curves?.civil.map((p) => ({ ...p, clockMinutes: p.clockMinutes === null ? null : p.clockMinutes + 60 })) ?? []);
	const values = $derived(
		curves ? [curves.civil, curves.standard, curves.meanSolar, ...(whatIf ? [shifted] : [])].flat().flatMap((p) => (p.clockMinutes === null ? [] : [p.clockMinutes])) : []
	);
	const low = $derived(Math.floor((Math.min(...values) - 5) / 30) * 30);
	const high = $derived(Math.ceil((Math.max(...values) + 5) / 30) * 30);
	// Later times are higher up.
	const y = (m: number) => HEIGHT - 20 - ((m - low) / (high - low)) * (HEIGHT - 30);
	const x = (i: number, n: number) => LEFT + (i / (n - 1)) * (WIDTH - LEFT - 8);
	const ticks = $derived.by(() => {
		const step = high - low > 360 ? 180 : 30;
		return values.length ? Array.from({ length: Math.floor((high - low) / step) + 1 }, (_, i) => low + i * step) : [];
	});

	/** A clock change stays in the line as a step; a wrap past midnight or a missing day breaks it. */
	function path(points: NoonPoint[]): string {
		let d = '';
		let previous: number | null = null;
		points.forEach((p, i) => {
			const m = p.clockMinutes;
			if (m !== null) d += `${previous === null || Math.abs(m - previous) > 720 ? 'M' : 'L'}${x(i, points.length).toFixed(1)} ${y(m).toFixed(1)}`;
			previous = m;
		});
		return d;
	}

	const tableDays = $derived.by(() => {
		const civil = curves?.civil ?? [];
		// Noon drifts under a minute a day; a clock change moves it half an hour or more.
		const jumps = (i: number) => i > 0 && i < civil.length && Math.abs((civil[i].clockMinutes ?? 0) - (civil[i - 1].clockMinutes ?? 0)) > 15;
		return civil.flatMap((p, i) => (p.dateIso.endsWith('-01') || jumps(i) || jumps(i + 1) ? [i] : []));
	});
	const range = $derived.by(() => {
		const all = curves?.civil.flatMap((p) => (p.clockMinutes === null ? [] : [p.clockMinutes])) ?? [];
		return all.length ? { from: hhmm(Math.min(...all)), to: hhmm(Math.max(...all)) } : null;
	});
</script>

<section aria-labelledby="noon-title" data-testid="noon-panel">
	<h2 id="noon-title">{t(ui.lang, 'noon.title')}</h2>
	<label class="check"><input type="checkbox" bind:checked={whatIf} />{t(ui.lang, 'noon.what-if')}</label>
	{#if whatIf}<p>{t(ui.lang, 'noon.what-if-note')}</p>{/if}

	{#if snapshot}
		<table class="data" data-testid="clocks">
			<caption>{t(ui.lang, 'noon.clocks')}</caption>
			<thead>
				<tr>
					<th scope="col">{t(ui.lang, 'noon.clock-name')}</th>
					<th scope="col">{t(ui.lang, 'noon.reading')}</th>
					<th scope="col">{t(ui.lang, 'noon.offset')}</th>
					{#if whatIf}<th scope="col">{t(ui.lang, 'noon.what-if-column')}</th>{/if}
				</tr>
			</thead>
			<tbody>
				{#each snapshot.clocks as c (c.clock)}
					<tr data-clock={c.clock}>
						<th scope="row">{name(c)}</th>
						<td data-column="reading">{reading(c.localMs)}</td>
						<td>{formatOffset(c.utcOffsetMin)}</td>
						{#if whatIf}
							<td data-column="what-if">{c.clock === 'civil' || c.clock === 'fixed-offset' ? reading(c.localMs + 3_600_000) : '–'}</td>
						{/if}
					</tr>
				{/each}
			</tbody>
		</table>
		{#if !snapshot.clocks.some((c) => c.clock === 'civil')}<p>{t(ui.lang, 'noon.no-civil')}</p>{/if}
		<p data-testid="sky">
			{snapshot.azimuthDeg === null
				? t(ui.lang, 'noon.sun-zenith', { altitude: degrees(snapshot.altitudeDeg) })
				: t(ui.lang, 'noon.sun', { altitude: degrees(snapshot.altitudeDeg), azimuth: degrees(snapshot.azimuthDeg) })}
		</p>
	{/if}

	{#if failure}<p role="alert">{t(ui.lang, failure === 'out-of-coverage' ? 'error.coverage' : 'error.figures')}</p>{/if}

	{#if annual && curves}
		<h3>{t(ui.lang, 'noon.day', { date: formatDate(ui.lang, Date.parse(annual.date)) })}</h3>
		{#if annual.noon}
			<dl class="tabular-nums">
				<dt>{t(ui.lang, 'noon.transit')}</dt>
				<dd data-testid="transit">{atClock(annual.noon.transitMs)}</dd>
				{#if annual.noon.maxAltitudeMs !== null && annual.noon.maxAltitudeDeg !== null}
					<dt>{t(ui.lang, 'noon.max-time')}</dt>
					<dd data-testid="max-time">{atClock(annual.noon.maxAltitudeMs)}</dd>
					<dt>{t(ui.lang, 'noon.max-altitude')}</dt>
					<dd>{degrees(annual.noon.maxAltitudeDeg)}°</dd>
				{/if}
			</dl>
		{:else}
			<p>{t(ui.lang, 'noon.none')}</p>
		{/if}

		<h3>{t(ui.lang, 'noon.curve', { year: String(annual.year) })}</h3>
		{#if range}<p>{t(ui.lang, 'noon.curve-summary', { ...range, year: String(annual.year) })}</p>{/if}
		<svg viewBox="0 0 {WIDTH} {HEIGHT}" role="img" aria-label={t(ui.lang, 'noon.curve', { year: String(annual.year) })}>
			{#each ticks as m (m)}
				<line class="grid" x1={LEFT} x2={WIDTH - 8} y1={y(m)} y2={y(m)} />
				<text x="4" y={y(m) + 4}>{hhmm(((m % 1440) + 1440) % 1440)}</text>
			{/each}
			{#each Array.from({ length: 12 }, (_, i) => i) as month (month)}
				<text x={LEFT + (month / 12) * (WIDTH - LEFT - 8)} y={HEIGHT - 4}>{month + 1}</text>
			{/each}
			{#if whatIf}<path class="what-if" d={path(shifted)} />{/if}
			<path d={path(curves.civil)} />
			<path class="standard" d={path(curves.standard)} />
			<path class="mean" d={path(curves.meanSolar)} />
		</svg>
		<p>{t(ui.lang, 'noon.curve-legend')} {whatIf ? t(ui.lang, 'noon.curve-legend-what-if') : ''}</p>
		<details>
			<summary>{t(ui.lang, 'noon.curve-table')}</summary>
			<table class="data">
				<thead>
					<tr>
						<th scope="col">{t(ui.lang, 'bar.date')}</th>
						<th scope="col">{t(ui.lang, 'noon.basis-civil')}</th>
						<th scope="col">{t(ui.lang, 'noon.basis-standard')}</th>
						<th scope="col">{t(ui.lang, 'noon.basis-mean')}</th>
					</tr>
				</thead>
				<tbody>
					{#each tableDays as i (i)}
						<tr data-date={annual.curves.civil[i].dateIso}>
							<th scope="row">{formatDate(ui.lang, Date.parse(annual.curves.civil[i].dateIso))}</th>
							<td>{hhmm(annual.curves.civil[i].clockMinutes)}</td>
							<td>{hhmm(annual.curves.standard[i].clockMinutes)}</td>
							<td>{hhmm(annual.curves.meanSolar[i].clockMinutes)}</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</details>
	{/if}
</section>

<style>
	.check {
		display: flex;
		gap: var(--space-2);
		align-items: center;
		min-height: var(--size-target);
	}

	svg {
		width: 100%;
		max-width: 45rem;
	}

	text {
		font-size: 12px;
		fill: var(--color-text);
	}

	.grid {
		stroke: var(--color-border);
		stroke-width: 0.5;
	}

	path {
		fill: none;
		stroke: var(--color-chart-boundary);
		stroke-width: 2;
	}

	.standard {
		stroke: var(--color-action);
		stroke-dasharray: 8 4;
	}

	.mean {
		stroke: var(--color-warning);
		stroke-dasharray: 2 3;
	}

	.what-if {
		stroke: var(--color-twilight-nautical);
		stroke-width: 6;
	}
</style>
