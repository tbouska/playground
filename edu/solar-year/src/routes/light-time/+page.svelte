<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { t } from '#lib/content/i18n.ts';
	import { ui } from '#lib/content/lang.svelte.ts';
	import ScenarioBar from '#lib/ui/ScenarioBar.svelte';
	import { getSession, type Session } from '#lib/ui/session.svelte.ts';

	let session = $state.raw<Session | null>(null);
	onMount(() => {
		session = getSession();
	});

	$effect(() => {
		if (!session) return;
		// One request per accepted change; reading the results must not ask again.
		void session.store.revision;
		untrack(session.refresh);
	});

	const linkError = $derived(session?.store.linkError);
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
	{/if}
</main>

<style>
	main {
		display: grid;
		gap: var(--space-4);
		padding: var(--space-4);
	}
</style>
