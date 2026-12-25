<script lang="ts">
	import { t } from '#lib/content/i18n.ts';
	import { ui } from '#lib/content/lang.svelte.ts';
	import SourceList from '#lib/ui/SourceList.svelte';
	import type { ResultBundle } from '#lib/worker/protocol.ts';

	type Topic = 'snapshot' | 'rows' | 'noon' | 'sundial' | 'analemma' | 'sites';
	/** The versions come from the bundle of the figure above, not from the running app. */
	let { bundle, topic }: { bundle: ResultBundle | undefined; topic: Topic } = $props();
	let open = $state(false);
	const teaching = $derived(bundle?.providerId.startsWith('teaching-earth:') ?? false);

	const EQUATIONS: Record<Topic, string> = {
		snapshot: 'sin h = sin φ · sin δ + cos φ · cos δ · cos H',
		rows: 'h = −0.8333°, −6°, −12°, −18°',
		noon: 'noon (min) = 720 − E − 4λ + offset',
		sundial: 'L = g / tan h',
		analemma: 'E = apparent − mean solar time',
		sites: 'sin h = sin φ · sin δ + cos φ · cos δ · cos H'
	};
</script>

{#if bundle}
	<details bind:open data-testid="how-{topic}">
		<summary>{t(ui.lang, 'how.title')}</summary>
		<!-- Built when opened, so closed disclosures add no text to the page. -->
		{#if open}
			<p>{t(ui.lang, 'how.model-version', { version: bundle.modelVersion })}</p>
			<p>{t(ui.lang, 'how.data-version', { version: bundle.dataVersion })}</p>
			<p>{t(ui.lang, 'how.provider', { provider: bundle.providerId })}</p>
			<h4>{t(ui.lang, 'how.method')}</h4>
			<p>{t(ui.lang, `how.note.${topic}`)}</p>
			<p><code>{EQUATIONS[topic]}</code></p>
			<h4>{t(ui.lang, 'how.approximations')}</h4>
			<ul>
				<li>{t(ui.lang, 'how.geocentric')}</li>
				<li>{t(ui.lang, 'how.ut1')}</li>
			</ul>
			<p>{t(ui.lang, teaching ? 'how.teaching' : 'how.checked')}</p>
			<h4>{t(ui.lang, 'how.sources')}</h4>
			<SourceList ids={teaching ? ['meeus', 'astronomy-engine'] : ['astronomy-engine', 'usno-api', 'jpl-horizons']} />
		{/if}
	</details>
{/if}

<style>
	summary {
		min-height: var(--size-target);
		cursor: pointer;
	}
</style>
