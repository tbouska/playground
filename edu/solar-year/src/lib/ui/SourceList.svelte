<script lang="ts">
	import { t } from '#lib/content/i18n.ts';
	import { ui } from '#lib/content/lang.svelte.ts';
	import { source } from '#lib/content/lesson.ts';

	/** Citations are quoted as published, in their own language. All of it is in the app, so it reads offline. */
	let { ids }: { ids: string[] } = $props();
	const sources = $derived(ids.map(source).filter((s) => s !== undefined));
</script>

<ul>
	{#each sources as s (s.id)}
		<li data-source={s.id}>
			{s.author}. <cite>{s.title}</cite>. {s.edition}. {s.locator}.
			{t(ui.lang, 'how.source-license', { license: s.license })}
			{t(ui.lang, 'how.source-accessed', { date: s.accessed })}.
			{#if s.url}<a href={s.url} rel="noreferrer noopener">{s.url}</a>{/if}
		</li>
	{/each}
</ul>

<style>
	li {
		overflow-wrap: anywhere;
	}
</style>
