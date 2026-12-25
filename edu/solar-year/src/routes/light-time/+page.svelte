<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { afterNavigate } from '$app/navigation';
	import { t } from '#lib/content/i18n.ts';
	import { ui } from '#lib/content/lang.svelte.ts';
	import { EARTH_VARIANTS } from '#lib/scenario/types.ts';
	import AnalemmaView from '#lib/ui/AnalemmaView.svelte';
	import DayRows from '#lib/ui/DayRows.svelte';
	import DeltaPlot from '#lib/ui/DeltaPlot.svelte';
	import { referenceRow, sunTimes } from '#lib/ui/row-text.ts';
	import EventTable from '#lib/ui/EventTable.svelte';
	import HowWeKnow from '#lib/ui/HowWeKnow.svelte';
	import NoonPanel from '#lib/ui/NoonPanel.svelte';
	import ScenarioBar from '#lib/ui/ScenarioBar.svelte';
	import SiteComparison from '#lib/ui/SiteComparison.svelte';
	import SundialView from '#lib/ui/SundialView.svelte';
	import { currentSession, getSession, type Session } from '#lib/ui/session.svelte.ts';

	/** A longer window is shown page by page; the 37-day lesson window still fits one page. */
	const PAGE = 37;

	let session = $state.raw<Session | null>(null);
	onMount(() => {
		// Coming back by the navigation, the address has lost the link: write it again.
		const returning = currentSession() !== null && !location.hash;
		session = getSession();
		if (returning) session.store.apply([]);
	});

	// The navigation's own link to this screen drops the address too, without remounting it.
	afterNavigate(({ type, from }) => {
		if (type === 'link' && from?.route.id === '/light-time' && !location.hash) session?.store.apply([]);
	});

	$effect(() => {
		if (!session) return;
		// One request per accepted change; reading the results must not ask again.
		void session.store.revision;
		untrack(session.refresh);
	});

	const linkError = $derived(session?.store.linkError);
	const bundle = $derived(session?.bundle('rows:main'));
	const failure = $derived(session?.error('rows:main'));
	const all = $derived(bundle?.rows ?? []);
	const pages = $derived(Math.max(1, Math.ceil(all.length / PAGE)));
	// A new window starts on its first page. The key is a string, so other changes leave the page alone.
	const windowKey = $derived(`${session?.store.view.fromDate}|${session?.store.view.days}`);
	let page = $derived.by(() => {
		void windowKey;
		return 0;
	});
	const shown = $derived(all.slice(page * PAGE, (page + 1) * PAGE));
	const axisMs = $derived(Math.max(86_400_000, ...all.map((r) => r.endMs - r.startMs)));
	const reference = $derived(referenceRow(all, session?.store.view.baselineDate));
	const zero = $derived(reference ? sunTimes(reference, reference.utcOffsetsMin[0]) : null);
</script>

<main data-route="light-time" data-transport={session?.results.transport}>
	{#if session}
		{#if linkError}
			<p role="alert">{t(ui.lang, linkError === 'invalid' ? 'link.invalid' : 'link.unsupported-version')}</p>
		{/if}
		{#if session.showVersionNotice}
			<div role="alert">
				<p>{t(ui.lang, 'link.version-diff')}</p>
				<ul>
					{#each session.store.versionDiff as d (d.field)}<li>{t(ui.lang, 'link.version-row', { field: d.field, link: d.link, current: d.current })}</li>{/each}
				</ul>
				<button type="button" onclick={session.acknowledgeVersions}>{t(ui.lang, 'link.show')}</button>
			</div>
		{/if}
		<ScenarioBar {session} />
		{#if !session.showVersionNotice}<HowWeKnow bundle={session.bundle('snapshot:main')} topic="snapshot" />{/if}
		{#if failure}<p role="alert">{t(ui.lang, failure === 'range-too-large' ? 'error.range' : 'error.figures')}</p>{/if}
		{#if !session.showVersionNotice}
			<!-- Shown also without rows: the window buttons are the way out of a window that cannot be computed. -->
			{@const clock = bundle?.rowClock ?? session.store.view.rowClock}
			<!-- The label follows the figures on screen, which change after the choice does. -->
			{@const variant = EARTH_VARIANTS.find((v) => session?.bundle('snapshot:main')?.providerId === `teaching-earth:${v}`)}
			{#if variant}
				<p data-testid="teaching-banner"><strong>{t(ui.lang, 'model.teaching-banner', { model: t(ui.lang, `model.${variant}`) })}</strong></p>
			{/if}
			<h2>{t(ui.lang, 'rows.title')}</h2>
			{#if pages > 1}
				<div class="pages">
					<button type="button" disabled={page === 0} onclick={() => (page -= 1)}>{t(ui.lang, 'rows.previous-page')}</button>
					<span>{t(ui.lang, 'rows.page', { page: page + 1, pages })}</span>
					<button type="button" disabled={page >= pages - 1} onclick={() => (page += 1)}>{t(ui.lang, 'rows.next-page')}</button>
				</div>
			{/if}
			<DayRows {session} rows={shown} {clock} {axisMs} />
			{#if reference}
				<DeltaPlot {session} rows={shown} {all} {axisMs} />
				<EventTable rows={shown} {all} {clock} {zero} offset={reference.utcOffsetsMin[0]} />
			{/if}
			<HowWeKnow {bundle} topic="rows" />
			<NoonPanel {session} />
			<HowWeKnow bundle={session.bundle('annual:main')} topic="noon" />
			<SundialView {session} />
			<HowWeKnow bundle={session.bundle('snapshot:main')} topic="sundial" />
			<AnalemmaView {session} />
			<HowWeKnow bundle={session.bundle('analemma:main')} topic="analemma" />
			<SiteComparison {session} />
			<HowWeKnow bundle={session.bundle('annual:main')} topic="sites" />
		{/if}
	{/if}
</main>

<style>
	main {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-4);
		padding: var(--space-4);
	}

	.pages {
		display: flex;
		gap: var(--space-3);
		align-items: center;
	}

	button {
		min-height: var(--size-target);
		font: inherit;
	}
</style>
