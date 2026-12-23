import { beforeEach, describe, expect, test, vi } from 'vitest';
import { createScenarioStore } from '#lib/scenario/store.svelte.ts';
import { initialState, presetClock } from '#lib/scenario/actions.ts';
import { encodeScenario } from '#lib/scenario/url.ts';

const history: ['push' | 'replace', string][] = [];
vi.mock('$app/navigation', () => ({
	pushState: (url: URL) => history.push(['push', url.hash]),
	replaceState: (url: URL) => history.push(['replace', url.hash])
}));

const versions = { providerId: 'p', modelVersion: 'm', dataVersion: 'd' };
const NOW = Date.UTC(2026, 11, 13, 11, 0);
const make = (fragment = '') => createScenarioStore({ versions, presetClock, nowMs: NOW, fragment });
const move = (store: ReturnType<typeof make>, minutes: number, commit: boolean) => store.dispatch({ type: 'set-instant', instantUtcMs: NOW + minutes * 60_000 }, commit);

describe('scenario store history', () => {
	beforeEach(() => {
		history.length = 0;
		vi.stubGlobal('location', { href: 'http://x/light-time', hash: '' });
	});

	test('a_slider_drag_adds_one_entry_and_never_overwrites_the_committed_one', () => {
		const store = make();
		move(store, 10, false);
		move(store, 20, false);
		store.commit();
		move(store, 30, true);
		expect(history.map(([kind]) => kind)).toEqual(['push', 'replace', 'push']);
	});

	test('a_commit_after_temporary_changes_replaces_their_entry', () => {
		const store = make();
		move(store, 10, false);
		move(store, 20, true);
		expect(history.map(([kind]) => kind)).toEqual(['push', 'replace']);
	});

	test('back_to_the_entry_without_a_link_restores_the_start', () => {
		const store = make();
		move(store, 10, true);
		expect(store.restoreFromLocation()).toBe(true);
		expect(store.scenario.instantUtcMs).toBe(NOW);
	});

	test('a_link_with_an_unknown_preset_is_refused', () => {
		const { scenario, view } = initialState(NOW, presetClock);
		for (const link of [
			encodeScenario({ ...scenario, observer: { kind: 'preset', siteId: 'atlantis' } }, view, versions),
			encodeScenario(scenario, { ...view, compare: [{ kind: 'preset', siteId: 'atlantis' }] }, versions)
		]) {
			const store = make(link);
			expect(store.linkError).toBe('invalid');
			expect(store.scenario.observer).toEqual({ kind: 'preset', siteId: 'pribram' });
		}
	});

	test('a_long_drag_writes_the_link_rarely_and_ends_on_the_last_position', () => {
		vi.useFakeTimers();
		const store = make();
		for (let i = 1; i <= 200; i++) {
			move(store, i, false);
			vi.advanceTimersByTime(10);
		}
		store.commit();
		expect(history.length).toBeLessThan(10);
		expect(history.at(-1)![1]).toBe(encodeScenario(store.scenario, store.view, versions));
		vi.useRealTimers();
	});

	test('back_to_a_start_entry_with_a_bad_link_restores_the_start', () => {
		vi.stubGlobal('location', { href: 'http://x/light-time#v1=bad', hash: '#v1=bad' });
		const store = make('#v1=bad');
		move(store, 10, true);
		expect(store.restoreFromLocation()).toBe(true);
		expect(store.scenario.instantUtcMs).toBe(NOW);
		expect(store.linkError).toBe('invalid');
	});

	test('back_keeps_the_language_the_learner_chose', () => {
		const { scenario, view } = initialState(NOW, presetClock);
		const hash = encodeScenario(scenario, view, versions, 'cs');
		const store = make();
		store.setLang('en');
		vi.stubGlobal('location', { href: `http://x/light-time${hash}`, hash });
		expect(store.restoreFromLocation()).toBe(true);
		expect(store.lang).toBe('en');
	});

	test('a_link_with_an_instant_far_outside_the_covered_years_is_refused', () => {
		const { scenario, view } = initialState(NOW, presetClock);
		expect(make(encodeScenario({ ...scenario, instantUtcMs: 8.64e15 }, view, versions)).linkError).toBe('invalid');
	});

	test('the_magnifier_starts_at_ten', () => {
		expect(make().view.magnifyK).toBe(10);
	});
});
