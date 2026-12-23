<script lang="ts">
	import { replaceState } from '$app/navigation';
	import { page } from '$app/state';
	import { t, type Lang } from '#lib/content/i18n.ts';
	import { ui } from '#lib/content/lang.svelte.ts';
	import { withLang } from '#lib/scenario/url.ts';
	import { loadPrefs, savePrefs } from '#lib/storage/prefs.ts';
	import { currentSession } from '#lib/ui/session.svelte.ts';

	/** `title` is the screen title in the current language; it is announced after a switch. */
	let { title }: { title: string } = $props();
	// Set only by a switch: a later route change is announced by SvelteKit, not twice.
	let announced = $state('');

	const choices: [Lang, string][] = [['cs', 'Čeština'], ['en', 'English']];

	// No navigation and no re-keying: route, state and the focused button stay where they are.
	function choose(lang: Lang) {
		// Stored even when already shown: the language may come from a link, and pressing it is a choice.
		savePrefs({ ...loadPrefs(), lang });
		ui.chosen = lang;
		currentSession()?.store.setLang(lang);
		if (lang === ui.lang) return;
		ui.lang = lang;
		document.documentElement.lang = lang;
		// A language named in the link wins on reload, so the link has to follow the choice.
		const hash = withLang(location.hash, lang);
		if (hash) replaceState(new URL(hash, location.href), page.state);
		announced = title;
	}
</script>

<div class="switch" role="group" aria-label={t(ui.lang, 'lang.group')}>
	{#each choices as [lang, name], i (lang)}
		{#if i > 0}<span aria-hidden="true">/</span>{/if}
		<button type="button" {lang} aria-pressed={ui.lang === lang} onclick={() => choose(lang)}>{name}</button>
	{/each}
</div>
<p class="visually-hidden" role="status">{announced}</p>

<style>
	.switch {
		display: flex;
		gap: 0.5rem;
		align-items: center;
		justify-content: flex-end;
		padding: 0.5rem 1rem;
	}

	button {
		min-height: 2.75rem;
		padding: 0 0.75rem;
		font: inherit;
		cursor: pointer;
	}

	button[aria-pressed='true'] {
		font-weight: 600;
		text-decoration: underline;
	}
</style>
