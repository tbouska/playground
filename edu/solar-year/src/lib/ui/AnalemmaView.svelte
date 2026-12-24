<script lang="ts">
	import { formatDate, formatNumber, formatTime } from '#lib/clock/format.ts';
	import { t } from '#lib/content/i18n.ts';
	import { ui } from '#lib/content/lang.svelte.ts';
	import { EARTH_VARIANTS, isEarthVariant } from '#lib/scenario/types.ts';
	import type { Session } from '#lib/ui/session.svelte.ts';

	let { session }: { session: Session } = $props();
	const data = $derived(session.bundle('analemma:main')?.analemma);
	const failure = $derived(session.error('analemma:main'));
	const marked = $derived(data?.samples.find((s) => s.dateIso === data.selectedDate));
	const number = (x: number) => formatNumber(ui.lang, x, 1);
	const day = (iso: string) => formatDate(ui.lang, Date.parse(iso));

	// Fixed axes, so the four models can be compared by eye.
	const eotX = (min: number) => 160 + (min / 18) * 150;
	const decY = (deg: number) => 120 - (deg / 25) * 110;

	/** Azimuth is drawn around the marked point, so a noon Sun in the north does not split at 0°. */
	const centre = $derived(marked?.azimuthDeg ?? data?.samples.find((s) => s.azimuthDeg !== null)?.azimuthDeg ?? 180);
	const turn = (az: number) => ((((az - centre + 180) % 360) + 360) % 360) - 180;
	const sky = $derived(data?.samples.flatMap((s) => (s.azimuthDeg === null ? [] : [{ ...s, dx: turn(s.azimuthDeg) }])) ?? []);
	const span = $derived(Math.max(10, ...sky.map((s) => Math.abs(s.dx))));
	const top = $derived(Math.min(90, Math.max(10, ...sky.map((s) => s.altitudeDeg)) + 5));
	const bottom = $derived(Math.max(-90, Math.min(-10, ...sky.map((s) => s.altitudeDeg)) - 5));
	const skyX = (dx: number) => 160 + (dx / span) * 150;
	const skyY = (alt: number) => 10 + ((top - alt) / (top - bottom)) * 220;
	const rows = $derived(data?.samples.filter((s) => s.dateIso.endsWith('-01') || s.dateIso === data.selectedDate) ?? []);
</script>

<section aria-labelledby="analemma-title" data-testid="analemma">
	<h2 id="analemma-title">{t(ui.lang, 'analemma.title')}</h2>
	<label>
		{t(ui.lang, 'analemma.model')}
		<select
			value={session.store.scenario.physics.variant}
			onchange={(e) => { const variant = e.currentTarget.value; if (isEarthVariant(variant)) session.store.dispatch({ type: 'set-variant', variant }); }}
		>
			{#each EARTH_VARIANTS as v (v)}<option value={v}>{t(ui.lang, `model.${v}`)}</option>{/each}
		</select>
	</label>
	{#if failure}<p role="alert">{t(ui.lang, failure === 'out-of-coverage' ? 'error.coverage' : 'error.figures')}</p>{/if}

	{#if data && marked}
		<p>{t(ui.lang, 'analemma.sampling', { year: String(data.year), time: formatTime(ui.lang, data.meanSolarHour * 3_600_000) })}</p>
		<p data-testid="marked-text">
			{t(ui.lang, 'analemma.marked', { date: day(data.selectedDate) })}
			{t(ui.lang, 'analemma.difference', { minutes: data.differenceMin, signed: `${data.differenceMin > 0 ? '+' : '−'}${Math.abs(data.differenceMin)}` })}
		</p>
		<div class="plots">
			<figure>
				<figcaption>{t(ui.lang, 'analemma.plot')}</figcaption>
				<svg viewBox="0 0 320 240" role="img" aria-label={t(ui.lang, 'analemma.plot')}>
					<line class="axis" x1="10" x2="310" y1={decY(0)} y2={decY(0)} />
					<line class="axis" x1={eotX(0)} x2={eotX(0)} y1="10" y2="230" />
					{#each [-15, 15] as m (m)}<text x={eotX(m)} y={decY(0) - 4} text-anchor="middle">{m} min</text>{/each}
					{#each [-20, 20] as d (d)}<text x={eotX(0) + 4} y={decY(d) + 4}>{d}°</text>{/each}
					{#each data.samples as s (s.dateIso)}<circle cx={eotX(s.equationOfTimeMin)} cy={decY(s.declinationDeg)} r="1.5" />{/each}
					<circle class="marked" data-testid="marked" data-date={marked.dateIso} cx={eotX(marked.equationOfTimeMin)} cy={decY(marked.declinationDeg)} r="6" />
				</svg>
			</figure>
			<figure>
				<figcaption>{t(ui.lang, 'analemma.sky')}</figcaption>
				<svg viewBox="0 0 320 240" role="img" aria-label={t(ui.lang, 'analemma.sky')}>
					<line class="axis" x1="10" x2="310" y1={skyY(0)} y2={skyY(0)} />
					<text x="10" y={skyY(0) - 4}>0°</text>
					<!-- Azimuth at the left edge, the middle and the right edge. -->
					{#each [-1, 0, 1] as side (side)}
						<text x={skyX(side * span)} y="238" text-anchor={side < 0 ? 'start' : side > 0 ? 'end' : 'middle'}>{Math.round(centre + side * span + 360) % 360}°</text>
					{/each}
					{#each sky as s (s.dateIso)}
						<circle class:hidden={!s.visible} data-visible={s.visible} cx={skyX(s.dx)} cy={skyY(s.altitudeDeg)} r={s.visible ? 1.5 : 2.5} />
					{/each}
					{#if marked.azimuthDeg !== null}<circle class="marked" cx={skyX(turn(marked.azimuthDeg))} cy={skyY(marked.altitudeDeg)} r="6" />{/if}
				</svg>
			</figure>
		</div>
		<p>{t(ui.lang, 'analemma.sky-legend')} {t(ui.lang, 'analemma.below', { count: data.samples.filter((s) => !s.visible).length })}</p>
		<details>
			<summary>{t(ui.lang, 'analemma.table')}</summary>
			<table class="data">
				<thead>
					<tr>
						<th scope="col">{t(ui.lang, 'bar.date')}</th>
						<th scope="col">{t(ui.lang, 'analemma.declination')}</th>
						<th scope="col">{t(ui.lang, 'analemma.eot')}</th>
						<th scope="col">{t(ui.lang, 'analemma.altitude')}</th>
						<th scope="col">{t(ui.lang, 'analemma.azimuth')}</th>
						<th scope="col">{t(ui.lang, 'analemma.visible')}</th>
					</tr>
				</thead>
				<tbody>
					{#each rows as s (s.dateIso)}
						<tr>
							<th scope="row">{day(s.dateIso)}</th>
							<td>{number(s.declinationDeg)}</td>
							<td>{number(s.equationOfTimeMin)}</td>
							<td>{number(s.altitudeDeg)}</td>
							<td>{s.azimuthDeg === null ? '–' : number(s.azimuthDeg)}</td>
							<td>{t(ui.lang, s.visible ? 'common.yes' : 'common.no')}</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</details>
	{/if}
</section>

<style>
	select {
		min-height: var(--size-target);
		max-width: 100%;
		font: inherit;
	}

	.plots {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-4);
	}

	figure {
		flex: 1 1 16rem;
		max-width: 28rem;
		margin: 0;
	}

	svg {
		width: 100%;
	}

	text {
		font-size: 11px;
		fill: var(--color-text);
	}

	.axis {
		stroke: var(--color-border);
	}

	circle {
		fill: var(--color-action);
	}

	.hidden {
		fill: none;
		stroke: var(--color-border);
	}

	.marked {
		fill: none;
		stroke: var(--color-warning);
		stroke-width: 2.5;
	}
</style>
