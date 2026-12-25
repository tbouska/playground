<script lang="ts">
	import { formatNumber, formatOffset } from '#lib/clock/format.ts';
	import { t, type MessageId } from '#lib/content/i18n.ts';
	import { ui } from '#lib/content/lang.svelte.ts';
	import { OBSERVER_PRESETS, presetSite } from '#lib/model/coverage.ts';
	import { MAX_COMPARE, type Observer } from '#lib/scenario/types.ts';
	import { dayName, duration, eventName, rowNote, timesIn } from '#lib/ui/row-text.ts';
	import type { Session } from '#lib/ui/session.svelte.ts';

	let { session }: { session: Session } = $props();
	const annual = $derived(session.bundle('annual:main')?.annual);
	const clock = $derived(session.bundle('annual:main')?.rowClock ?? session.store.view.rowClock);
	const failure = $derived(session.error('annual:main'));
	const compare = $derived(session.store.view.compare);
	/** The filled places and one empty one, up to three. */
	const slots = $derived(Array.from({ length: Math.min(compare.length + 1, MAX_COMPARE) }, (_, i) => i));

	const name = (o: Observer) => (o.kind === 'preset' ? t(ui.lang, `site.${o.siteId}` as MessageId) : t(ui.lang, 'bar.custom'));
	const where = (o: Observer) => (o.kind === 'custom' ? o : presetSite(o.siteId));
	const degrees = (x: number) => formatNumber(ui.lang, x, 2);
	const clockName = $derived(clock.kind === 'civil' ? clock.zoneId : formatOffset(clock.kind === 'fixed-offset' ? clock.offsetMinutes : 0));

	function use(observer: Observer) {
		const { scenario, view } = session.store;
		// A custom place has no zone of its own, so a solar or universal clock gives way to the rows' clock first.
		if (observer.kind === 'custom' && scenario.clock.kind !== 'civil' && scenario.clock.kind !== 'fixed-offset') {
			const rows = $state.snapshot(view.rowClock);
			session.store.dispatch({ type: 'set-clock', clock: rows.kind === 'earth-utc' ? { kind: 'fixed-offset', offsetMinutes: 0 } : rows }, false);
		}
		session.store.dispatch({ type: 'set-observer', observer: $state.snapshot(observer) });
	}

	function choose(i: number, siteId: string) {
		if (!siteId && i >= compare.length) return;
		session.store.dispatch({ type: 'set-compare', slot: (i + 1) as 1 | 2 | 3, observer: siteId ? { kind: 'preset', siteId } : null });
	}
</script>

<section aria-labelledby="sites-title" data-testid="site-comparison">
	<h2 id="sites-title">{t(ui.lang, 'sites.title')}</h2>
	<div class="slots">
		{#each slots as i (i)}
			{@const chosen = compare[i]}
			<label>
				{t(ui.lang, 'sites.slot', { n: i + 1 })}
				<select value={chosen?.kind === 'preset' ? chosen.siteId : chosen ? 'custom' : ''} onchange={(e) => choose(i, e.currentTarget.value)}>
					<option value="">{t(ui.lang, 'sites.none')}</option>
					{#if chosen?.kind === 'custom'}<option value="custom" disabled>{t(ui.lang, 'bar.custom')}</option>{/if}
					{#each OBSERVER_PRESETS as p (p.id)}<option value={p.id}>{t(ui.lang, `site.${p.id}` as MessageId)}</option>{/each}
				</select>
			</label>
		{/each}
	</div>

	{#if failure}<p role="alert">{t(ui.lang, failure === 'out-of-coverage' ? 'error.coverage' : 'error.figures')}</p>{/if}

	{#if annual}
		<!-- Wider than a phone: it scrolls sideways, also from the keyboard. -->
		<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
		<div class="scroll" role="region" aria-label={t(ui.lang, 'sites.title')} tabindex="0">
			<table class="data">
				<caption>{t(ui.lang, 'sites.caption', { date: dayName(ui.lang, annual.date), clock: clockName })}</caption>
				<thead>
					<tr>
						<th scope="col">{t(ui.lang, 'bar.place')}</th>
						<th scope="col">{t(ui.lang, 'sites.latitude')}</th>
						<th scope="col">{t(ui.lang, 'sites.longitude')}</th>
						<th scope="col">{eventName(ui.lang, 'sunrise')}</th>
						<th scope="col">{eventName(ui.lang, 'noon')}</th>
						<th scope="col">{eventName(ui.lang, 'sunset')}</th>
						<th scope="col">{t(ui.lang, 'rows.daylight')}</th>
						<th scope="col">{t(ui.lang, 'table.note')}</th>
						<th scope="col">{t(ui.lang, 'sites.action')}</th>
					</tr>
				</thead>
				<tbody>
					{#each annual.sites as { observer, row }, i (i)}
						{@const at = where(observer)}
						<tr data-site={observer.kind === 'preset' ? observer.siteId : 'custom'}>
							<th scope="row">
								{name(observer)}
								{#if observer.kind === 'preset' && presetSite(observer.siteId)?.approximate}<small>({t(ui.lang, 'sites.approximate')})</small>{/if}
							</th>
							<td>{at ? degrees(at.latitudeDeg) : '–'}</td>
							<td>{at ? degrees(at.longitudeEastDeg) : '–'}</td>
							<td data-column="sunrise">{timesIn(row, 'sunrise', clock)}</td>
							<td data-column="noon">{timesIn(row, 'noon', clock)}</td>
							<td data-column="sunset">{timesIn(row, 'sunset', clock)}</td>
							<td>{duration(ui.lang, row.daylightS)}</td>
							<td class="remark">{rowNote(ui.lang, row, clock)}</td>
							<td>
								<button type="button" aria-label="{t(ui.lang, 'sites.use')}: {name(observer)}" onclick={() => use(observer)}>
									{t(ui.lang, 'sites.use')}
								</button>
							</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	{/if}
</section>

<style>
	.slots {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-3);
	}

	label {
		display: grid;
		gap: var(--space-1);
	}

	select,
	button {
		min-height: var(--size-target);
		font: inherit;
	}

	.scroll {
		overflow-x: auto;
	}

	table {
		white-space: nowrap;
	}

	/* Headings, buttons and notes wrap, so the table fits the page column. */
	thead th,
	small,
	button,
	.remark {
		white-space: normal;
	}

	small {
		display: block;
	}

	.remark:not(:empty) {
		min-width: 8rem;
	}
</style>
