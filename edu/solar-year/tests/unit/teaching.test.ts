import { describe, expect, it } from 'vitest';
import { analemmaSamples } from '#lib/model/analemma.ts';
import { equationOfTimeMin } from '#lib/model/noon.ts';
import { teachingProvider } from '#lib/model/teaching.ts';
import { createContext, computeStream } from '#lib/worker/compute.ts';
import type { Req } from '#lib/worker/protocol.ts';

const DAYS = Array.from({ length: 365 }, (_, i) => Date.UTC(2026, 0, 1 + i, 12));
const largest = (v: Parameters<typeof teachingProvider>[0]) => {
	const p = teachingProvider(v);
	return Math.max(...DAYS.map((t) => Math.abs(equationOfTimeMin(p, t))));
};
const pribram = { latitudeDeg: 49.69, longitudeEastDeg: 14.01 };

describe('the teaching models', () => {
	it('gives_no_equation_of_time_without_tilt_and_eccentricity', () => {
		expect(largest('circular-zero-tilt') * 60).toBeLessThan(1);
	});

	it('gives_each_cause_its_own_size', () => {
		expect(largest('zero-tilt')).toBeGreaterThan(7); // orbit shape alone, about 7.7 min
		expect(largest('zero-tilt')).toBeLessThan(8);
		expect(largest('circular')).toBeGreaterThan(9.5); // tilt alone, about 10 min
		expect(largest('circular')).toBeLessThan(10.5);
		expect(largest('real')).toBeGreaterThan(16);
	});

	it('keeps_every_variant_on_one_mean_sun', () => {
		const sidereal = (['circular', 'zero-tilt', 'circular-zero-tilt'] as const).map((v) => teachingProvider(v).gastHours(DAYS[100]));
		expect(new Set(sidereal).size).toBe(1);
		expect(Math.abs(sidereal[0] - teachingProvider('real').gastHours(DAYS[100]))).toBeLessThan(0.01);
	});

	it('labels_no_teaching_model_as_real', () => {
		expect(teachingProvider('circular').id).toBe('teaching-earth:circular');
	});
});

describe('the analemma', () => {
	it('samples_the_same_local_mean_time_under_two_clocks_that_differ_in_daylight_saving', async () => {
		const samplesOn = async (zoneId: string) => {
			const req: Req = {
				revision: 1, group: 'analemma',
				scenario: {
					schemaVersion: 1, instantUtcMs: Date.UTC(2026, 6, 1, 10), observer: { kind: 'preset', siteId: 'pribram' },
					physics: { kind: 'real', bodyId: 'earth', profileId: 'earth-2000-2050', variant: 'real' },
					clock: { kind: 'civil', zoneId }, calendar: { kind: 'proleptic-gregorian' }, layerProfileId: 'earth-standard'
				}
			};
			for await (const res of computeStream(createContext(), req, { unitDays: 30, chunkDays: 30 })) if ('bundle' in res) return res.bundle.analemma!.samples;
		};
		const prague = await samplesOn('Europe/Prague'); // summer time on that day
		expect(prague).toEqual(await samplesOn('Africa/Abidjan')); // none
		expect(prague![0].instantUtcMs).toBe(Date.UTC(2026, 0, 1, 12) - (14.01 / 15) * 3_600_000);
	});

	it('keeps_the_plotted_date_when_the_instant_falls_on_the_day_before_in_utc', () => {
		const [first] = analemmaSamples(teachingProvider('real'), { latitudeDeg: -37.81, longitudeEastDeg: 144.96 }, 2026, 6);
		expect(first.dateIso).toBe('2026-01-01');
		expect(new Date(first.instantUtcMs).toISOString().slice(0, 10)).toBe('2025-12-31');
	});

	it('marks_points_below_the_horizon_invisible', () => {
		const samples = analemmaSamples(teachingProvider('real'), { ...pribram, latitudeDeg: 75 }, 2026, 12);
		expect(samples.some((s) => !s.visible)).toBe(true);
		for (const s of samples) expect(s.visible).toBe(s.altitudeDeg > -0.8333);
	});
});
