<script lang="ts">
	import { dateAfter, type Clock } from '#lib/clock/civil.ts';
	import { formatDate, formatOffset, formatTime, parseNumber } from '#lib/clock/format.ts';
	import { t, type MessageId } from '#lib/content/i18n.ts';
	import { ui } from '#lib/content/lang.svelte.ts';
	import { OBSERVER_PRESETS } from '#lib/model/coverage.ts';
	import { createCustomSite } from '#lib/scenario/actions.ts';
	import { clockOffset, dayOf, noonOn, onDate, resolveWall, shiftDays, wallAt } from '#lib/scenario/selection.ts';
	import type { Session } from '#lib/ui/session.svelte.ts';

	let { session }: { session: Session } = $props();
	const store = $derived(session.store);
	const rowClock = $derived(store.view.rowClock);
	const instant = $derived(store.scenario.instantUtcMs);
	const wall = $derived(wallAt(rowClock, instant));

	// Drafts of the typed fields: they follow the selection until the learner edits them.
	let draftDate = $derived(wall.date);
	let draftTime = $derived(wall.time);
	/** A typed time that the clock skips or shows twice: nothing changes until one of these is chosen. */
	let choice = $state<{ message: MessageId; typed: string; options: { label: string; ms: number }[] } | null>(null);
	let noNoon = $state(false);

	const encode = (c: Clock) => (c.kind === 'civil' ? `civil:${c.zoneId}` : c.kind === 'fixed-offset' ? `fixed:${c.offsetMinutes}` : c.kind);
	const decode = (v: string): Clock | undefined => {
		if (v.startsWith('civil:')) return { kind: 'civil', zoneId: v.slice(6) };
		if (v.startsWith('fixed:')) return { kind: 'fixed-offset', offsetMinutes: Number(v.slice(6)) };
		return v === 'earth-utc' || v === 'local-mean-solar' || v === 'apparent-solar' ? { kind: v } : undefined;
	};
	const clockName = (c: Clock) =>
		c.kind === 'civil' ? c.zoneId
		: c.kind === 'fixed-offset' ? t(ui.lang, 'clock.fixed', { offset: formatOffset(c.offsetMinutes) })
		: c.kind === 'earth-utc' ? t(ui.lang, 'clock.earth-utc')
		: t(ui.lang, c.kind === 'local-mean-solar' ? 'term.local-mean-solar-time' : 'term.apparent-solar-time');

	const zones = Intl.supportedValuesOf('timeZone');
	const offsets = Array.from({ length: 105 }, (_, i) => -720 + i * 15);
	const custom = $derived(store.scenario.observer.kind === 'custom');

	/** Every control ends here: the window follows the selected day, then the instant changes, as one history entry. */
	function select(ms: number, commit = true) {
		choice = null;
		noNoon = false;
		const { date } = wallAt(rowClock, ms);
		const { fromDate, days } = store.view;
		if (date < fromDate || date > dateAfter(fromDate, days - 1).label) store.dispatch({ type: 'set-window', fromDate: date, days }, false);
		store.dispatch({ type: 'set-instant', instantUtcMs: ms }, commit);
	}

	function jump(e: SubmitEvent) {
		e.preventDefault();
		const r = resolveWall(rowClock, draftDate, draftTime);
		if (r.kind === 'ok') return select(r.instantMs);
		const label = (ms: number) => wallAt(rowClock, ms).time;
		choice = r.kind === 'gap'
			? { message: 'gap.message', typed: draftTime, options: [{ label: t(ui.lang, 'gap.use', { time: label(r.nextValidMs) }), ms: r.nextValidMs }] }
			: {
					message: 'fold.message', typed: draftTime,
					options: [r.firstMs, r.secondMs].map((ms) => ({ label: t(ui.lang, 'fold.choose', { time: label(ms), offset: formatOffset(clockOffset(rowClock, ms)) }), ms }))
				};
	}

	function findNoon() {
		const ms = noonOn(store.scenario.observer, rowClock, wall.date);
		if (ms === null) noNoon = true;
		else select(ms);
	}

	function clockNoon() {
		const r = resolveWall(rowClock, wall.date, '12:00');
		select(r.kind === 'ok' ? r.instantMs : r.kind === 'gap' ? r.nextValidMs : r.firstMs);
	}

	// Sliders: a pointer drag commits on release; arrow keys stay temporary until Enter or leaving the slider (REQ-001.6).
	let keyed = false;
	const slider = {
		onkeydown: (e: KeyboardEvent) => {
			keyed = e.key !== 'Enter';
			if (e.key === 'Enter') store.commit();
		},
		onpointerdown: () => (keyed = false),
		onchange: () => { if (!keyed) store.commit(); },
		onblur: () => store.commit()
	};

	const day = $derived(dayOf(rowClock, wall.date));
	const year = $derived(wall.date.slice(0, 4));
	const dayOfYear = $derived((Date.parse(wall.date) - Date.parse(`${year}-01-01`)) / 86_400_000);
	const daysInYear = $derived((Date.UTC(Number(year) + 1, 0, 1) - Date.UTC(Number(year), 0, 1)) / 86_400_000);
	const minute = $derived(Math.floor((instant - day.startMs) / 60_000));

	// Place.
	let wantsCustom = $state(false);
	const showCustom = $derived(custom || wantsCustom);
	let latitude = $state('');
	let longitude = $state('');
	let zone = $state('');
	let customError = $state<string | null>(null);

	function choosePlace(value: string) {
		wantsCustom = value === 'custom';
		customError = null;
		if (!wantsCustom) store.dispatch({ type: 'set-observer', observer: { kind: 'preset', siteId: value } });
	}

	function applyCustom(e: SubmitEvent) {
		e.preventDefault();
		const lat = parseNumber(ui.lang, latitude);
		const lon = parseNumber(ui.lang, longitude);
		const bad = [lat, lon].find((n) => !n.ok);
		if (bad && !bad.ok) {
			customError = t(ui.lang, bad.reason === 'ambiguous' ? 'input.ambiguous-number' : 'input.invalid-number', { example: bad.example });
			return;
		}
		if (!lat.ok || !lon.ok) return;
		const site = createCustomSite(lat.value, lon.value, decode(zone));
		if (!site.ok) {
			customError = t(ui.lang, site.error === 'latitude' ? 'custom.error-latitude' : site.error === 'zone' ? 'custom.error-zone' : 'custom.error-height');
			return;
		}
		customError = null;
		store.dispatch({ type: 'set-clock', clock: site.clock }, false);
		store.dispatch({ type: 'set-observer', observer: site.observer });
	}

	const snapshot = $derived(session.bundle('snapshot:main')?.snapshot);
	const failure = $derived(session.error('snapshot:main'));
	const readout = $derived(snapshot?.clocks.find((c) => c.clock === store.scenario.clock.kind) ?? snapshot?.clocks[0]);
	const readoutText = $derived.by(() => {
		if (!readout) return '';
		// Solar clocks carry fractions of a minute: round them, so apparent solar noon reads 12:00.
		const solar = readout.clock === 'local-mean-solar' || readout.clock === 'apparent-solar';
		const ms = solar ? Math.round(readout.localMs / 60_000) * 60_000 : readout.localMs;
		const clock = { kind: readout.clock, zoneId: readout.zoneId, offsetMinutes: readout.utcOffsetMin } as Clock;
		return `${formatDate(ui.lang, ms)}, ${formatTime(ui.lang, ms)} (${clockName(clock)}, ${formatOffset(readout.utcOffsetMin)})`;
	});
</script>

{#snippet clockOptions(solar: boolean)}
	{#if solar}
		<optgroup label={t(ui.lang, 'clock.other')}>
			{#each ['earth-utc', 'local-mean-solar', 'apparent-solar'] as const as kind (kind)}
				<option value={kind} disabled={custom}>{clockName({ kind })}</option>
			{/each}
		</optgroup>
	{/if}
	<optgroup label={t(ui.lang, 'clock.zones')}>
		{#each zones as id (id)}<option value={`civil:${id}`}>{id}</option>{/each}
	</optgroup>
	<optgroup label={t(ui.lang, 'clock.offsets')}>
		{#each offsets as m (m)}<option value={`fixed:${m}`}>{formatOffset(m)}</option>{/each}
	</optgroup>
{/snippet}

<section class="bar" aria-label={t(ui.lang, 'bar.label')}>
	<div class="row">
		<div class="field">
			<label for="bar-place">{t(ui.lang, 'bar.place')}</label>
			<select id="bar-place" value={showCustom ? 'custom' : store.scenario.observer.kind === 'preset' ? store.scenario.observer.siteId : 'custom'} onchange={(e) => choosePlace(e.currentTarget.value)}>
				{#each OBSERVER_PRESETS as p (p.id)}<option value={p.id}>{t(ui.lang, `site.${p.id}` as MessageId)}</option>{/each}
				<option value="custom">{t(ui.lang, 'bar.custom')}</option>
			</select>
		</div>
		<div class="field">
			<label for="bar-clock">{t(ui.lang, 'bar.clock')}</label>
			<select id="bar-clock" value={encode(store.scenario.clock)} onchange={(e) => { const clock = decode(e.currentTarget.value); if (clock) store.dispatch({ type: 'set-clock', clock }); }}>
				{@render clockOptions(true)}
			</select>
		</div>
	</div>

	{#if showCustom}
		<form class="row" novalidate onsubmit={applyCustom}>
			<label>{t(ui.lang, 'custom.latitude')}<input inputmode="decimal" bind:value={latitude} /></label>
			<label>{t(ui.lang, 'custom.longitude')}<input inputmode="decimal" bind:value={longitude} /></label>
			<div class="field">
				<label for="bar-zone">{t(ui.lang, 'custom.zone')}</label>
				<select id="bar-zone" bind:value={zone}>
					<option value="">{t(ui.lang, 'custom.choose')}</option>
					{@render clockOptions(false)}
				</select>
			</div>
			<button type="submit">{t(ui.lang, 'custom.apply')}</button>
			{#if customError}<p class="error" role="alert">{customError}</p>{/if}
		</form>
	{/if}

	<form class="row" onsubmit={jump}>
		<label>{t(ui.lang, 'bar.date')}<input type="date" min="2000-01-01" max="2050-12-31" required bind:value={draftDate} /></label>
		<label>{t(ui.lang, 'bar.time', { clock: clockName(rowClock) })}<input type="time" required bind:value={draftTime} /></label>
		<button type="submit">{t(ui.lang, 'bar.jump')}</button>
	</form>

	{#if choice}
		<div class="row" role="alert">
			<p>{t(ui.lang, choice.message, { time: choice.typed })}</p>
			{#each choice.options as o (o.ms)}<button type="button" onclick={() => select(o.ms)}>{o.label}</button>{/each}
		</div>
	{/if}

	<div class="row">
		<button type="button" onclick={() => select(shiftDays(rowClock, instant, -1))}>{t(ui.lang, 'bar.previous-day')}</button>
		<button type="button" onclick={() => select(shiftDays(rowClock, instant, 1))}>{t(ui.lang, 'bar.next-day')}</button>
		<button type="button" onclick={() => select(instant - 600_000)}>{t(ui.lang, 'bar.earlier')}</button>
		<button type="button" onclick={() => select(instant + 600_000)}>{t(ui.lang, 'bar.later')}</button>
		<button type="button" onclick={findNoon}>{t(ui.lang, 'bar.find-noon')}</button>
		<button type="button" onclick={clockNoon}>{t(ui.lang, 'bar.clock-noon')}</button>
	</div>
	{#if noNoon}<p role="alert">{t(ui.lang, 'noon.none')}</p>{/if}

	<label class="wide">{t(ui.lang, 'bar.day-slider')}
		<input type="range" min="0" max={daysInYear - 1} value={dayOfYear} aria-valuetext={formatDate(ui.lang, Date.parse(wall.date))}
			oninput={(e) => select(onDate(rowClock, instant, dateAfter(`${year}-01-01`, Number(e.currentTarget.value)).label), false)} {...slider} />
	</label>
	<label class="wide">{t(ui.lang, 'bar.time-slider')}
		<input type="range" min="0" max={(day.endMs - day.startMs) / 60_000 - 5} step="5" value={minute} aria-valuetext={wall.time}
			oninput={(e) => select(day.startMs + Number(e.currentTarget.value) * 60_000, false)} {...slider} />
	</label>

	<p class="tabular-nums">
		<strong>{t(ui.lang, 'readout.label')}:</strong>
		<span data-testid="readout">{readoutText}</span>
		<span data-testid="updating" role="status">{session.results.updating ? t(ui.lang, 'status.updating') : ''}</span>
	</p>
	{#if failure}<p class="error" role="alert">{t(ui.lang, failure === 'out-of-coverage' ? 'error.coverage' : 'error.figures')}</p>{/if}
</section>

<style>
	.bar {
		display: grid;
		gap: var(--space-3);
	}

	.row {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-3);
		align-items: end;
		margin: 0;
	}

	label,
	.field {
		display: grid;
		gap: var(--space-1);
		max-width: 100%;
	}

	.wide input {
		width: 100%;
	}

	input,
	select,
	button {
		min-height: var(--size-target);
		max-width: 100%;
		font: inherit;
	}

	button {
		cursor: pointer;
	}

	.error {
		color: var(--color-warning);
	}
</style>
