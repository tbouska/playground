import 'fake-indexeddb/auto';
import { IDBFactory, IDBObjectStore } from 'fake-indexeddb';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { exportProgress } from '#lib/storage/export.ts';
import { loadPrefs, resetPrefs, savePrefs } from '#lib/storage/prefs.ts';
import { hasUnsavedProgress, lessonDone, markLessonDone, resetProgress } from '#lib/storage/progress.ts';

const stored = new Map<string, string>();

beforeEach(async () => {
	vi.restoreAllMocks();
	stored.clear();
	vi.stubGlobal('localStorage', {
		getItem: (k: string) => stored.get(k) ?? null,
		setItem: (k: string, v: string) => void stored.set(k, v),
		removeItem: (k: string) => void stored.delete(k)
	});
	vi.stubGlobal('indexedDB', new IDBFactory());
	await resetProgress();
});

describe('lesson progress', () => {
	it('keeps_a_completion_marker', async () => {
		await markLessonDone('st-lucy', 1000);
		expect(await lessonDone('st-lucy')).toBe(1000);
		expect(await lessonDone('other')).toBeNull();
		expect(hasUnsavedProgress()).toBe(false);
	});

	it('keeps_the_marker_for_the_visit_and_exports_it_when_the_write_fails', async () => {
		vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(() => {
			throw new DOMException('full', 'QuotaExceededError');
		});
		await markLessonDone('st-lucy', 2000);
		expect(hasUnsavedProgress()).toBe(true);
		expect(await lessonDone('st-lucy')).toBe(2000);
		expect(JSON.parse(await exportProgress()).lessonProgress).toEqual([{ lessonId: 'st-lucy', doneAtMs: 2000 }]);
	});

	it('keeps_the_markers_when_the_reset_is_refused', async () => {
		vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(() => {
			throw new DOMException('full', 'QuotaExceededError');
		});
		await markLessonDone('st-lucy', 2000);
		vi.spyOn(IDBObjectStore.prototype, 'clear').mockImplementation(() => {
			throw new DOMException('blocked', 'InvalidStateError');
		});
		await expect(resetProgress()).rejects.toThrow();
		expect(await lessonDone('st-lucy')).toBe(2000);
		vi.restoreAllMocks();
		await resetProgress();
	});

	it('resets_only_the_scope_it_names', async () => {
		savePrefs({ v: 1, lang: 'en', clock24h: true, magnify: 10 });
		await markLessonDone('st-lucy', 1000);
		await resetProgress();
		expect(await lessonDone('st-lucy')).toBeNull();
		expect(loadPrefs().lang).toBe('en');

		await markLessonDone('st-lucy', 3000);
		resetPrefs();
		expect(loadPrefs().lang).toBe('cs');
		expect(await lessonDone('st-lucy')).toBe(3000);
	});

	it('exports_an_envelope_with_version_units_and_clock_context', async () => {
		await markLessonDone('st-lucy', 1000);
		const envelope = JSON.parse(await exportProgress());
		expect(envelope).toMatchObject({ v: 1, lessonProgress: [{ lessonId: 'st-lucy', doneAtMs: 1000 }] });
		expect(envelope.units.doneAtMs).toContain('1970');
		expect(envelope.clockContext).toContain('UTC');
	});
});
