<script lang="ts">
	import { t, type MessageId } from '#lib/content/i18n.ts';
	import { ui } from '#lib/content/lang.svelte.ts';
	import type { Lesson } from '#lib/content/lesson.ts';

	let { lesson, step, note = $bindable(), onopen }: { lesson: string; step: Lesson['steps'][number]; note: string; onopen: () => void } = $props();
	const key = (part: 'title' | 'text') => `lesson.${lesson}.${step.id}.${part}` as MessageId;
</script>

<section aria-labelledby="step-title" data-step={step.id}>
	<h3 id="step-title">{t(ui.lang, key('title'))}</h3>
	<p>{t(ui.lang, key('text'))}</p>
	{#if step.kind === 'ask' || step.kind === 'reflect'}
		<label>{t(ui.lang, 'calendar.note')}<textarea rows="3" bind:value={note}></textarea></label>
	{/if}
	{#if step.actions.length > 0}
		<button type="button" onclick={onopen}>{t(ui.lang, 'calendar.open-step')}</button>
	{/if}
</section>

<style>
	label {
		display: grid;
		gap: var(--space-1);
		max-width: 40rem;
	}

	textarea,
	button {
		font: inherit;
	}

	button {
		min-height: var(--size-target);
		cursor: pointer;
	}
</style>
