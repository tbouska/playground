import { describe, expect, it } from 'vitest';
import type { Clock } from '#lib/clock/civil.ts';
import { initialState, step, type PresetClock, type ScenarioAction, type StoreState } from '#lib/scenario/actions.ts';
import type { LinkVersions, Observer } from '#lib/scenario/types.ts';
import { decodeScenario, encodeScenario } from '#lib/scenario/url.ts';

const versions: LinkVersions = { providerId: 'astronomy-engine@2.1.19', modelVersion: '0.1.0+abc', dataVersion: '0123456789ab' };
const NOW = Date.UTC(2026, 11, 13, 10, 58);

const CLOCKS: Record<string, Clock> = {
	pribram: { kind: 'civil', zoneId: 'Europe/Prague' },
	greenwich: { kind: 'civil', zoneId: 'Europe/London' },
	'pole-north': { kind: 'fixed-offset', offsetMinutes: 0 },
	'australia-melbourne': { kind: 'civil', zoneId: 'Australia/Melbourne' }
};
const presetClock: PresetClock = (id) => CLOCKS[id];
const preset = (siteId: string): Observer => ({ kind: 'preset', siteId });
const custom: Observer = { kind: 'custom', bodyId: 'earth', latitudeDeg: 12.5, longitudeEastDeg: -45.25, datumId: 'wgs84', heightM: 120 };

const start = (): StoreState => initialState(NOW, presetClock);
const run = (s: StoreState, a: ScenarioAction) => {
	const r = step(s, a, presetClock);
	if (!r.ok) throw new Error(r.error);
	return r.state;
};
const rejected = (s: StoreState, a: ScenarioAction) => {
	const r = step(s, a, presetClock);
	expect(r.ok, JSON.stringify(a)).toBe(false);
	return r.ok ? '' : r.error;
};
/** A link built by hand from any object, so tests can forge payloads the encoder would never write. */
const forge = (payload: unknown) => `#v1=${Buffer.from(JSON.stringify(payload)).toString('base64url')}`;
const goodPayload = () => {
	const s = start();
	return { scenario: s.scenario, view: s.view, versions, lang: 'cs' };
};

describe('link round trip', () => {
	it('returns_the_same_scenario_view_and_language_and_no_version_difference', () => {
		const s = start();
		const decoded = decodeScenario(encodeScenario(s.scenario, s.view, versions, 'cs'), versions);
		expect(decoded).toEqual({ scenario: s.scenario, view: s.view, lang: 'cs', versionDiff: [] });
	});

	it('keeps_a_custom_observer_with_a_pole_meridian_the_compare_list_and_the_baseline', () => {
		let s = start();
		s = run(s, { type: 'set-observer', observer: { ...custom, latitudeDeg: 90, poleMeridianEastDeg: 15 } });
		s = run(s, { type: 'set-compare', slot: 1, observer: preset('greenwich') });
		s = run(s, { type: 'set-compare', slot: 2, observer: custom });
		s = run(s, { type: 'set-baseline', date: '2026-06-21' });
		s = run(s, { type: 'set-window', fromDate: '2026-12-01', days: 37 });
		s = run(s, { type: 'set-variant', variant: 'circular-zero-tilt' });
		const decoded = decodeScenario(encodeScenario(s.scenario, s.view, versions), versions);
		expect(decoded).toEqual({ scenario: s.scenario, view: s.view, versionDiff: [] });
	});

	it('writes_a_url_safe_fragment_that_encodes_to_the_same_text_again', () => {
		const s = start();
		const fragment = encodeScenario(s.scenario, s.view, versions, 'en');
		expect(fragment).toMatch(/^#v1=[A-Za-z0-9_-]+$/);
		const d = decodeScenario(fragment, versions);
		if ('error' in d) throw new Error(d.error);
		expect(encodeScenario(d.scenario, d.view, versions, d.lang)).toBe(fragment);
	});

	it('accepts_a_fragment_without_the_leading_hash', () => {
		const s = start();
		expect('error' in decodeScenario(encodeScenario(s.scenario, s.view, versions).slice(1), versions)).toBe(false);
	});
});

describe('versions', () => {
	it('reports_each_version_a_link_was_made_with_that_differs_from_the_running_one', () => {
		const s = start();
		const old = { providerId: 'astronomy-engine@2.1.19', modelVersion: '0.0.9+old', dataVersion: 'ffffffffffff' };
		const d = decodeScenario(encodeScenario(s.scenario, s.view, old), versions);
		if ('error' in d) throw new Error(d.error);
		expect(d.versionDiff).toEqual([
			{ field: 'modelVersion', link: '0.0.9+old', current: versions.modelVersion },
			{ field: 'dataVersion', link: 'ffffffffffff', current: versions.dataVersion }
		]);
	});

	it('refuses_a_newer_link_format_by_its_prefix_and_by_its_schema_version', () => {
		expect(decodeScenario('#v2=e30', versions)).toEqual({ error: 'unsupported-version' });
		const p = goodPayload();
		expect(decodeScenario(forge({ ...p, scenario: { ...p.scenario, schemaVersion: 2 } }), versions)).toEqual({ error: 'unsupported-version' });
	});
});

describe('invalid links', () => {
	const bad = (label: string, fragment: string) => it(`refuses_${label}`, () => expect(decodeScenario(fragment, versions)).toEqual({ error: 'invalid' }));
	const p = goodPayload();

	bad('an_empty_fragment', '');
	bad('a_fragment_with_no_version_prefix', '#abc');
	bad('characters_outside_base64url', '#v1=!!!');
	bad('text_that_is_not_json', `#v1=${Buffer.from('not json').toString('base64url')}`);
	bad('a_json_array', forge([1, 2]));
	bad('a_payload_without_a_view', forge({ scenario: p.scenario, versions }));
	bad('a_latitude_above_90', forge({ ...p, scenario: { ...p.scenario, observer: { ...custom, latitudeDeg: 91 } } }));
	bad('a_longitude_that_is_not_normalized', forge({ ...p, scenario: { ...p.scenario, observer: { ...custom, longitudeEastDeg: 190 }, clock: { kind: 'fixed-offset', offsetMinutes: 0 } } }));
	bad('an_unknown_time_zone', forge({ ...p, scenario: { ...p.scenario, clock: { kind: 'civil', zoneId: 'Mars/Olympus' } } }));
	bad('a_date_that_does_not_exist', forge({ ...p, view: { ...p.view, fromDate: '2026-02-30' } }));
	bad('a_window_of_zero_days', forge({ ...p, view: { ...p.view, days: 0 } }));
	bad('a_window_of_more_than_a_year_and_a_day', forge({ ...p, view: { ...p.view, days: 400 } }));
	bad('four_compare_observers', forge({ ...p, view: { ...p.view, compare: [preset('a'), preset('b'), preset('c'), preset('d')] } }));
	bad('a_custom_observer_on_the_UTC_clock', forge({ ...p, scenario: { ...p.scenario, observer: custom, clock: { kind: 'earth-utc' } } }));
	bad('a_row_clock_that_cannot_carry_rows', forge({ ...p, view: { ...p.view, rowClock: { kind: 'apparent-solar' } } }));
	bad('an_unknown_language', forge({ ...p, lang: 'de' }));
	bad('a_non_numeric_instant', forge({ ...p, scenario: { ...p.scenario, instantUtcMs: '2026' } }));
	bad('an_instant_outside_the_date_range', forge({ ...p, scenario: { ...p.scenario, instantUtcMs: 9e15 } }));
	bad('an_unknown_earth_variant', forge({ ...p, scenario: { ...p.scenario, physics: { ...p.scenario.physics, variant: 'flat' } } }));
	bad('a_missing_version_string', forge({ ...p, versions: { providerId: 'x', modelVersion: 'y' } }));
	bad('a_fragment_longer_than_8192_characters', `#v1=${'A'.repeat(9000)}`);

	it('drops_unknown_keys_so_a_proto_key_cannot_reach_the_state', () => {
		const json = JSON.stringify(goodPayload()).replace('{"scenario"', '{"__proto__":{"polluted":true},"scenario"');
		const d = decodeScenario(`#v1=${Buffer.from(json).toString('base64url')}`, versions);
		if ('error' in d) throw new Error(d.error);
		expect(({} as Record<string, unknown>).polluted).toBeUndefined();
		expect(Object.keys(d).sort()).toEqual(['lang', 'scenario', 'versionDiff', 'view']);
		expect(Object.getOwnPropertyNames(d.scenario)).not.toContain('__proto__');
	});
});

describe('actions and the revision', () => {
	it('raises_the_revision_by_one_for_each_accepted_action_of_each_kind', () => {
		let s = start();
		const actions: ScenarioAction[] = [
			{ type: 'set-instant', instantUtcMs: NOW + 3_600_000 },
			{ type: 'set-observer', observer: preset('greenwich') },
			{ type: 'set-clock', clock: { kind: 'fixed-offset', offsetMinutes: 345 } },
			{ type: 'set-window', fromDate: '2026-12-01', days: 37 },
			{ type: 'set-baseline', date: '2026-06-21' },
			{ type: 'set-compare', slot: 1, observer: preset('pribram') },
			{ type: 'set-variant', variant: 'circular' },
			{ type: 'set-magnify', k: 20 },
			{ type: 'open-panel', panel: 'daylight' }
		];
		actions.forEach((a, i) => {
			s = run(s, a);
			expect(s.revision, a.type).toBe(i + 1);
		});
		expect(s.scenario.instantUtcMs).toBe(NOW + 3_600_000);
		expect(s.view.panel).toBe('daylight');
		expect(s.scenario.physics.variant).toBe('circular');
	});

	it('leaves_the_state_and_the_revision_alone_when_an_action_is_refused', () => {
		const s = start();
		const refused: ScenarioAction[] = [
			{ type: 'set-instant', instantUtcMs: NaN },
			{ type: 'set-observer', observer: preset('atlantis') },
			{ type: 'set-observer', observer: { ...custom, latitudeDeg: 95 } },
			{ type: 'set-clock', clock: { kind: 'civil', zoneId: 'Mars/Olympus' } },
			{ type: 'set-window', fromDate: '2026-13-01', days: 7 },
			{ type: 'set-window', fromDate: '2026-12-01', days: 0 },
			{ type: 'set-baseline', date: 'yesterday' },
			{ type: 'set-variant', variant: 'flat' as never },
			{ type: 'set-magnify', k: 0 },
			{ type: 'open-panel', panel: 'Not A Slug' }
		];
		for (const a of refused) expect(rejected(s, a)).toBeTruthy();
		expect(s.revision).toBe(0);
	});
});

describe('clock rules', () => {
	it('moves_the_clock_to_the_new_preset_default_while_the_clock_is_still_the_old_default', () => {
		const s = run(start(), { type: 'set-observer', observer: preset('greenwich') });
		expect(s.scenario.clock).toEqual(CLOCKS.greenwich);
		expect(s.view.rowClock).toEqual(CLOCKS.greenwich);
	});

	it('keeps_a_clock_the_learner_chose_when_the_preset_changes', () => {
		let s = run(start(), { type: 'set-clock', clock: { kind: 'fixed-offset', offsetMinutes: 345 } });
		s = run(s, { type: 'set-observer', observer: preset('greenwich') });
		expect(s.scenario.clock).toEqual({ kind: 'fixed-offset', offsetMinutes: 345 });
	});

	it('follows_a_fixed_offset_on_the_pole_preset_and_back', () => {
		let s = run(start(), { type: 'set-observer', observer: preset('pole-north') });
		expect(s.scenario.clock).toEqual({ kind: 'fixed-offset', offsetMinutes: 0 });
		s = run(s, { type: 'set-observer', observer: preset('pribram') });
		expect(s.scenario.clock).toEqual(CLOCKS.pribram);
	});

	it('keeps_the_clock_when_the_learner_leaves_a_custom_observer_for_a_preset', () => {
		let s = run(start(), { type: 'set-observer', observer: custom });
		s = run(s, { type: 'set-observer', observer: preset('greenwich') });
		expect(s.scenario.clock).toEqual(CLOCKS.pribram);
	});

	it('accepts_a_custom_observer_only_with_a_civil_or_fixed_offset_clock', () => {
		const utc = run(start(), { type: 'set-clock', clock: { kind: 'earth-utc' } });
		expect(rejected(utc, { type: 'set-observer', observer: custom })).toContain('custom observer');
		const civil = run(utc, { type: 'set-clock', clock: { kind: 'civil', zoneId: 'America/Sao_Paulo' } });
		expect(run(civil, { type: 'set-observer', observer: custom }).scenario.observer).toEqual(custom);
		const withCustom = run(start(), { type: 'set-observer', observer: custom });
		expect(rejected(withCustom, { type: 'set-clock', clock: { kind: 'earth-utc' } })).toContain('custom observer');
		expect(rejected(withCustom, { type: 'set-clock', clock: { kind: 'apparent-solar' } })).toContain('custom observer');
	});

	it('lets_the_solar_clocks_label_an_instant_without_changing_the_row_clock', () => {
		const s = run(start(), { type: 'set-clock', clock: { kind: 'apparent-solar' } });
		expect(s.scenario.clock).toEqual({ kind: 'apparent-solar' });
		expect(s.view.rowClock).toEqual(CLOCKS.pribram);
	});

	it('falls_back_to_the_UTC_clock_when_the_default_preset_is_not_known', () => {
		expect(initialState(NOW, () => undefined).scenario.clock).toEqual({ kind: 'earth-utc' });
	});
});

describe('compare slots', () => {
	const names = (s: StoreState) => s.view.compare.map((o) => (o.kind === 'preset' ? o.siteId : 'custom'));

	it('fills_in_order_replaces_in_place_and_removes_with_a_shift', () => {
		let s = start();
		rejected(s, { type: 'set-compare', slot: 2, observer: preset('greenwich') });
		s = run(s, { type: 'set-compare', slot: 1, observer: preset('greenwich') });
		s = run(s, { type: 'set-compare', slot: 2, observer: preset('pole-north') });
		s = run(s, { type: 'set-compare', slot: 3, observer: preset('australia-melbourne') });
		s = run(s, { type: 'set-compare', slot: 2, observer: preset('pribram') });
		expect(names(s)).toEqual(['greenwich', 'pribram', 'australia-melbourne']);
		s = run(s, { type: 'set-compare', slot: 1, observer: null });
		expect(names(s)).toEqual(['pribram', 'australia-melbourne']);
		rejected(s, { type: 'set-compare', slot: 3, observer: null });
		rejected(s, { type: 'set-compare', slot: 4 as never, observer: preset('greenwich') });
	});
});
