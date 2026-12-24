<script lang="ts">
	import { formatNumber, NUMBER_EXAMPLE, parseNumber } from '#lib/clock/format.ts';
	import { t } from '#lib/content/i18n.ts';
	import { ui } from '#lib/content/lang.svelte.ts';
	import { presetSite } from '#lib/model/coverage.ts';
	import type { Session } from '#lib/ui/session.svelte.ts';

	let { session }: { session: Session } = $props();
	const result = $derived(session.bundle('snapshot:main')?.snapshot?.shadowPerMetre);

	const pole = $derived.by(() => {
		const o = session.store.scenario.observer;
		return Math.abs((o.kind === 'custom' ? o : presetSite(o.siteId))?.latitudeDeg ?? 0) === 90;
	});

	let typed = $state('1');
	const height = $derived.by(() => {
		const n = parseNumber(ui.lang, typed);
		return n.ok && n.value > 0 && n.value <= 1000 ? n.value : null;
	});
	/** The drawn shadow stops at the edge; the figure in the text is the whole length. */
	const drawn = $derived(result?.status === 'ok' ? Math.min(90, 30 * result.lengthM) : 0);
	const bearing = $derived(result?.status === 'ok' ? Math.round(result.bearingDeg) % 360 : 0);
</script>

<section aria-labelledby="sundial-title" data-testid="sundial">
	<h2 id="sundial-title">{t(ui.lang, 'sundial.title')}</h2>
	<p><strong>{t(ui.lang, 'safety.sun')}</strong></p>
	<label>{t(ui.lang, 'sundial.height')} <input inputmode="decimal" bind:value={typed} aria-invalid={height === null} /></label>
	{#if height === null}<p class="error" role="alert">{t(ui.lang, 'sundial.height-error', { example: NUMBER_EXAMPLE[ui.lang] })}</p>{/if}

	{#if result}
		<p data-testid="shadow">
			{#if result.status === 'unavailable'}
				{t(ui.lang, `sundial.${result.reason}`)}
			{:else if height !== null}
				{t(ui.lang, pole ? 'sundial.shadow-pole' : 'sundial.shadow', { length: formatNumber(ui.lang, result.lengthM * height, 2), bearing })}
			{/if}
		</p>
		<svg viewBox="-100 -100 200 200" role="img" aria-label={t(ui.lang, pole ? 'sundial.image-pole' : 'sundial.image')}>
			<circle class="dial" r="95" />
			{#if !pole}<text y="-80" text-anchor="middle">{t(ui.lang, 'sundial.north')}</text>{/if}
			{#if result.status === 'ok'}
				<line class="shadow" y2={-drawn} transform="rotate({result.bearingDeg})" />
			{/if}
			<circle class="gnomon" r="4" />
		</svg>
	{/if}
	<p>{t(ui.lang, 'sundial.exclusions')}</p>
</section>

<style>
	input {
		min-height: var(--size-target);
		font: inherit;
	}

	svg {
		width: 100%;
		max-width: 14rem;
	}

	.dial {
		fill: var(--color-paper);
		stroke: var(--color-border);
	}

	.shadow {
		stroke: var(--color-night);
		stroke-width: 6;
	}

	.gnomon {
		fill: var(--color-action);
	}

	text {
		fill: var(--color-text);
	}

	.error {
		color: var(--color-warning);
	}
</style>
