import { describe, expect, it } from 'vitest';
import { OBSERVER_PRESETS, presetSite } from '#lib/model/coverage.ts';
import { createCustomSite, initialState, normalizeLongitude, presetClock, step } from '#lib/scenario/actions.ts';
import { isKnownZone } from '#lib/scenario/types.ts';
import { computeStream, createContext } from '#lib/worker/compute.ts';

const prague = { kind: 'civil', zoneId: 'Europe/Prague' } as const;
const fixed = (offsetMinutes: number) => ({ kind: 'fixed-offset', offsetMinutes }) as const;
const civil = (zoneId: string) => ({ kind: 'civil', zoneId }) as const;

// The contract of T-024, typed here independently of the data file.
const CONTRACT = [
	['pribram', 49.69, 14.01, prague],
	['praha', 50.08, 14.44, prague],
	['ostrava', 49.82, 18.26, prague],
	['cheb', 50.08, 12.37, prague],
	['greenwich', 51.48, 0, civil('Europe/London')],
	['meridian-15e', 49.69, 15, fixed(60)],
	['norway-tromso', 69.65, 18.96, civil('Europe/Oslo')],
	['equator', 0, 15, fixed(60)],
	['australia-melbourne', -37.81, 144.96, civil('Australia/Melbourne')],
	['pole-north', 90, 0, fixed(0)],
	['pole-south', -90, 0, fixed(0)]
] as const;

describe('observer presets', () => {
	it('lists_exactly_the_contract_sites_with_their_clocks', () => {
		expect(OBSERVER_PRESETS.map((s) => [s.id, s.latitudeDeg, s.longitudeEastDeg, s.clock])).toEqual(CONTRACT);
	});

	it.each(OBSERVER_PRESETS)('$id stays within 0.05 degrees of its recorded source', (site) => {
		expect(Math.abs(site.latitudeDeg - site.source.latitudeDeg)).toBeLessThanOrEqual(0.05);
		expect(Math.abs(site.longitudeEastDeg - site.source.longitudeEastDeg)).toBeLessThanOrEqual(0.05);
		expect(site.source.name).not.toBe('');
		if (site.clock.kind === 'civil') expect(isKnownZone(site.clock.zoneId)).toBe(true);
	});

	it('marks_city_centres_as_approximate', () => {
		expect(OBSERVER_PRESETS.filter((s) => !s.approximate).map((s) => s.id)).toEqual(['meridian-15e', 'equator', 'pole-north', 'pole-south']);
	});

	it('gives_both_poles_a_pole_meridian', () => {
		expect([presetSite('pole-north')?.poleMeridianEastDeg, presetSite('pole-south')?.poleMeridianEastDeg]).toEqual([0, 0]);
	});

	it('starts_at_pribram_on_prague_time', () => {
		const s = initialState(0, presetClock);
		expect([s.scenario.observer, s.scenario.clock]).toEqual([{ kind: 'preset', siteId: 'pribram' }, prague]);
	});

	it('refuses_an_unknown_preset', () => {
		expect(step(initialState(0, presetClock), { type: 'set-observer', observer: { kind: 'preset', siteId: 'atlantis' } }, presetClock).ok).toBe(false);
	});

	it.each(OBSERVER_PRESETS.map((s) => s.id))('the_worker_answers_for_%s', async (siteId) => {
		const scenario = { ...initialState(Date.UTC(2026, 11, 13, 11), presetClock).scenario, observer: { kind: 'preset', siteId } as const };
		const results = [];
		for await (const r of computeStream(createContext(), { revision: 1, group: 'snapshot', scenario }, { unitDays: 30, chunkDays: 30 })) results.push(r);
		expect(results).toEqual([expect.objectContaining({ bundle: expect.anything() })]);
	});
});

describe('custom site', () => {
	it('normalizes_longitude_to_the_half_open_range', () => {
		expect([190, -190, 180, -180, 540, 14.01].map(normalizeLongitude)).toEqual([-170, 170, -180, -180, -180, 14.01]);
		expect(createCustomSite(10, 190, prague)).toMatchObject({ ok: true, observer: { longitudeEastDeg: -170 } });
	});

	it.each([91, -90.001, NaN])('rejects_latitude_%s', (latitude) => {
		expect(createCustomSite(latitude, 0, prague)).toEqual({ ok: false, error: 'latitude' });
	});

	it('rejects_a_longitude_that_is_not_a_number', () => {
		expect(createCustomSite(0, Infinity, prague)).toEqual({ ok: false, error: 'longitude' });
	});

	it.each([undefined, { kind: 'earth-utc' } as const, { kind: 'apparent-solar' } as const, civil('Mars/Olympus')])('rejects_a_site_without_a_zone_%#', (clock) => {
		expect(createCustomSite(10, 10, clock)).toEqual({ ok: false, error: 'zone' });
	});

	it('gives_a_pole_the_entered_longitude_as_its_meridian', () => {
		expect(createCustomSite(90, 190, fixed(0))).toMatchObject({ ok: true, observer: { poleMeridianEastDeg: -170 } });
	});

	it('is_accepted_by_the_store_step', () => {
		const made = createCustomSite(10, 20, fixed(120));
		if (!made.ok) throw new Error(made.error);
		const state = initialState(0, presetClock);
		const onClock = step(state, { type: 'set-clock', clock: made.clock }, presetClock);
		expect(onClock.ok && step(onClock.state, { type: 'set-observer', observer: made.observer }, presetClock).ok).toBe(true);
	});
});
