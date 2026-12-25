<script lang="ts">
	import { t, type MessageId } from '#lib/content/i18n.ts';
	import { ui } from '#lib/content/lang.svelte.ts';
	import { exportProgress } from '#lib/storage/export.ts';
	import { resetPrefs } from '#lib/storage/prefs.ts';
	import { resetProgress } from '#lib/storage/progress.ts';
	import { currentSession } from '#lib/ui/session.svelte.ts';

	/** `unsaved` says storage refused a marker; `onreset` lets the page forget what it showed. */
	let { unsaved, onreset }: { unsaved: boolean; onreset: () => void } = $props();
	let message = $state<MessageId | null>(null);

	async function download() {
		const url = URL.createObjectURL(new Blob([await exportProgress()], { type: 'application/json' }));
		const a = document.createElement('a');
		a.href = url;
		a.download = 'solar-year-progress.json';
		a.click();
		URL.revokeObjectURL(url);
	}

	async function clearProgress() {
		try {
			await resetProgress();
			message = 'data.progress-cleared';
			onreset();
		} catch {
			message = 'data.failed';
		}
	}

	function clearPrefs() {
		resetPrefs();
		// The screen and new links follow at once, not only after a reload.
		ui.lang = 'cs';
		ui.chosen = undefined;
		document.documentElement.lang = 'cs';
		currentSession()?.store.setLang('cs');
		message = 'data.prefs-cleared';
	}
</script>

<section aria-labelledby="data-title">
	<h2 id="data-title">{t(ui.lang, 'data.title')}</h2>
	{#if unsaved}<p role="alert">{t(ui.lang, 'data.unsaved')}</p>{/if}
	<div>
		<button type="button" onclick={download}>{t(ui.lang, 'data.export')}</button>
		<button type="button" onclick={clearProgress}>{t(ui.lang, 'data.reset-progress')}</button>
		<button type="button" onclick={clearPrefs}>{t(ui.lang, 'data.reset-prefs')}</button>
	</div>
	{#if message}<p role="status">{t(ui.lang, message)}</p>{/if}
</section>

<style>
	div {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-3);
	}

	button {
		min-height: var(--size-target);
		font: inherit;
		cursor: pointer;
	}
</style>
