<script module lang="ts">
	import { LESSON_YEARS } from '#lib/content/lesson.ts';

	// Kept while the learner is in the lab and back; a reload starts the lesson over.
	const clamp = (year: number) => Math.min(Math.max(year, LESSON_YEARS.first), LESSON_YEARS.last);
	const visit = $state({ step: 0, year: clamp(new Date().getFullYear()), notes: {} as Record<string, string> });
</script>

<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { t, type MessageId } from '#lib/content/i18n.ts';
	import { ui } from '#lib/content/lang.svelte.ts';
	import { actionsFor, CLAIMS, ST_LUCY } from '#lib/content/lesson.ts';
	import type { ScenarioAction } from '#lib/scenario/actions.ts';
	import { hasUnsavedProgress, lessonDone, markLessonDone } from '#lib/storage/progress.ts';
	import DataControls from '#lib/ui/DataControls.svelte';
	import LessonStep from '#lib/ui/LessonStep.svelte';
	import { getSession } from '#lib/ui/session.svelte.ts';
	import SourceList from '#lib/ui/SourceList.svelte';

	const years = Array.from({ length: LESSON_YEARS.last - LESSON_YEARS.first + 1 }, (_, i) => LESSON_YEARS.first + i);
	const observe = ST_LUCY.steps.find((s) => s.kind === 'observe')!;
	const claims = CLAIMS.filter((c) => ST_LUCY.claimIds.includes(c.id));
	const step = $derived(ST_LUCY.steps[visit.step]);

	let done = $state(false);
	let unsaved = $state(false);
	onMount(async () => {
		unsaved = hasUnsavedProgress();
		done = (await lessonDone(ST_LUCY.id)) !== null;
	});

	async function finish() {
		await markLessonDone(ST_LUCY.id, Date.now());
		unsaved = hasUnsavedProgress();
		done = true;
	}

	/** The lab opens first, then takes the whole list as one change, so Back returns here. */
	async function openLab(actions: ScenarioAction[]) {
		const list = actionsFor(actions, visit.year);
		await goto(resolve('/light-time'));
		getSession().store.apply(list);
	}
</script>

<main data-route="calendar">
	<section aria-labelledby="proverb-date">
		<h2 id="proverb-date">{t(ui.lang, 'calendar.date')}</h2>
		<blockquote>
			<p lang="cs" data-testid="verse">{ST_LUCY.verse.cs}</p>
			{#if ST_LUCY.verse.review === 'candidate'}<p class="label" data-testid="verse-review">{t(ui.lang, 'calendar.candidate')}</p>{/if}
		</blockquote>
		{#if ui.lang === 'en'}
			<p data-testid="sense">{t(ui.lang, 'calendar.sense')}: {ST_LUCY.senseEn.text}</p>
			{#if ST_LUCY.senseEn.review === 'candidate'}<p class="label" data-testid="sense-review">{t(ui.lang, 'calendar.candidate')}</p>{/if}
		{/if}
		<div class="test">
			<label>{t(ui.lang, 'calendar.year')}
				<select bind:value={visit.year}>
					{#each years as year (year)}<option value={year}>{year}</option>{/each}
				</select>
			</label>
			<button type="button" onclick={() => openLab(observe.actions)}>{t(ui.lang, 'calendar.test')}</button>
		</div>
	</section>

	<nav aria-label={t(ui.lang, 'calendar.steps')}>
		<ol>
			{#each ST_LUCY.steps as s, i (s.id)}
				<li><button type="button" aria-current={i === visit.step ? 'step' : undefined} onclick={() => (visit.step = i)}>{t(ui.lang, `lesson.${ST_LUCY.id}.${s.id}.title` as MessageId)}</button></li>
			{/each}
		</ol>
	</nav>

	<LessonStep lesson={ST_LUCY.id} {step} bind:note={() => visit.notes[step.id] ?? '', (v) => (visit.notes[step.id] = v)} onopen={() => openLab(step.actions)} />

	<div class="test">
		<button type="button" disabled={visit.step === 0} onclick={() => (visit.step -= 1)}>{t(ui.lang, 'calendar.back')}</button>
		{#if visit.step < ST_LUCY.steps.length - 1}
			<button type="button" onclick={() => (visit.step += 1)}>{t(ui.lang, 'calendar.next')}</button>
		{:else}
			<button type="button" onclick={finish}>{t(ui.lang, 'calendar.finish')}</button>
		{/if}
	</div>
	{#if done}<p data-testid="done">{t(ui.lang, 'calendar.done')}</p>{/if}

	<section aria-labelledby="claims-title">
		<h2 id="claims-title">{t(ui.lang, 'calendar.claims')}</h2>
		{#each ['physical', 'historical'] as const as type (type)}
			<h3>{t(ui.lang, `calendar.${type}`)}</h3>
			<ul data-testid="claims-{type}">
				{#each claims.filter((c) => c.type === type) as claim (claim.id)}
					<li data-claim={claim.id}>
						{t(ui.lang, claim.statementKey as MessageId)}
						<strong>({t(ui.lang, `review.${claim.review}`)})</strong>
						{#if claim.evidenceIds.length > 0}<SourceList ids={claim.evidenceIds} />{/if}
					</li>
				{/each}
			</ul>
		{/each}
	</section>

	<DataControls {unsaved} onreset={() => ((done = false), (unsaved = false))} />
</main>

<style>
	main {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-4);
		padding: var(--space-4);
	}

	blockquote {
		margin: 0;
		font-family: 'Baskervville', serif;
		font-size: 1.5rem;
	}

	.label {
		margin: 0;
		font-family: 'Source Sans 3', system-ui, sans-serif;
		font-size: var(--text-label);
		font-style: italic;
	}

	.test {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-3);
		align-items: end;
	}

	label {
		display: grid;
		gap: var(--space-1);
	}

	ol {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
		padding: 0;
		list-style-position: inside;
	}

	select,
	button {
		min-height: var(--size-target);
		font: inherit;
		cursor: pointer;
	}

	button[aria-current] {
		font-weight: 600;
		text-decoration: underline;
	}
</style>
