<script lang="ts">
	import { t, type MessageId } from '#lib/content/i18n.ts';
	import { ui } from '#lib/content/lang.svelte.ts';

	let { route, what }: { route: string; what: MessageId } = $props();
</script>

<main data-route={route}>
	<h2>{t(ui.lang, 'unavailable.title')}</h2>
	<p>{t(ui.lang, what)}</p>
</main>

<style>
	main {
		padding: var(--space-4);
	}
</style>
