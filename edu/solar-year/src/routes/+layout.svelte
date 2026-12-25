<script lang="ts">
	import '../app.css';
	import { onMount } from 'svelte';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { t, type MessageId } from '#lib/content/i18n.ts';
	import { ui } from '#lib/content/lang.svelte.ts';
	import LangSwitch from '#lib/ui/LangSwitch.svelte';

	const SCREENS: Record<string, MessageId> = {
		'/': 'screen.start',
		'/calendar': 'screen.calendar',
		'/light-time': 'screen.light-time',
		'/world-lab': 'screen.world-lab',
		'/fieldwork': 'screen.fieldwork'
	};

	const DESTINATIONS = ['/calendar', '/light-time', '/world-lab', '/fieldwork'] as const;

	let { children } = $props();
	let mounted = $state(false);
	const screen = $derived(t(ui.lang, SCREENS[page.route.id ?? '/'] ?? 'screen.start'));

	onMount(() => {
		// boot.js has already chosen from the link or the stored preference.
		ui.lang = document.documentElement.lang === 'en' ? 'en' : 'cs';
		mounted = true;
	});
</script>

<svelte:head>
	<title>{mounted ? `${screen} – ${t(ui.lang, 'app.title')}` : 'Sluneční rok / Solar year'}</title>
</svelte:head>

{#if mounted}
	<header>
		<LangSwitch title={screen} />
		<nav aria-label={t(ui.lang, 'nav.label')}>
			{#each DESTINATIONS as path (path)}
				<a href={resolve(path)} aria-current={page.route.id === path ? 'page' : undefined}>{t(ui.lang, SCREENS[path])}</a>
			{/each}
		</nav>
		<h1>{screen}</h1>
	</header>
	{@render children()}
{:else}
	<main class="shell" aria-busy="true"></main>
	<noscript>
		<p lang="cs">Tato aplikace potřebuje JavaScript.</p>
		<p lang="en">This app needs JavaScript.</p>
	</noscript>
{/if}

<style>
	nav {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-3);
		padding: 0 1rem;
	}

	nav a {
		display: inline-flex;
		align-items: center;
		min-height: var(--size-target);
		color: var(--color-action);
	}

	nav a[aria-current] {
		font-weight: 600;
	}

	h1 {
		margin: 0;
		padding: 0 1rem;
		font-family: 'Baskervville', serif;
		font-weight: 400;
	}
</style>
