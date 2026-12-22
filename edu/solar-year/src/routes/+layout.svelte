<script lang="ts">
	import '../app.css';
	import { onMount } from 'svelte';

	let { children } = $props();
	let mounted = $state(false);
	onMount(() => {
		mounted = true;
	});
</script>

<svelte:head>
	<title>Sluneční rok / Solar year</title>
</svelte:head>

{#if mounted}
	{@render children()}
{:else}
	<main class="shell" aria-busy="true"></main>
	<noscript>
		<p lang="cs">Tato aplikace potřebuje JavaScript.</p>
		<p lang="en">This app needs JavaScript.</p>
	</noscript>
{/if}
