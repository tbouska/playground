<script lang="ts">
	import { resolve } from '$app/paths';
	import { t } from '#lib/content/i18n.ts';
	import { ui } from '#lib/content/lang.svelte.ts';
</script>

<main data-route="start">
	<p>{t(ui.lang, 'start.intro')}</p>
	<p class="choices">
		<a href={resolve('/calendar')}>{t(ui.lang, 'start.proverb')}</a>
		<a href={resolve('/light-time')}>{t(ui.lang, 'start.lab')}</a>
	</p>
	<p>{t(ui.lang, 'safety.sun')}</p>
</main>

<style>
	main {
		padding: var(--space-4);
	}

	.choices {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-4);
	}

	a {
		display: inline-flex;
		align-items: center;
		min-height: var(--size-target);
		padding: 0 var(--space-4);
		border: 1px solid var(--color-action);
		color: var(--color-action);
		font-weight: 600;
	}
</style>
