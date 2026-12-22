import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import horizon from '#lib/data/horizon.json';
import { brent, findRoot, GRAZING_RATE_DEG_PER_MIN, solveEvents, THRESHOLDS, type ThresholdId } from '#lib/model/events.ts';
import { validateFixture } from '../fixtures/schema';

type Fn =
	| { type: 'sine'; A: number; B: number; periodMs: number; phase0Rad: number; originMs: number }
	| { type: 'parabola'; centerMs: number; peakOverThresholdDeg: number; curvatureDegPerMin2: number };
interface Case {
	id: string;
	fn: Fn;
	thresholdDeg: number;
	windowStartMs: number;
	windowEndMs: number;
	expected: { roots: { instantUtcMs: number; direction: 'ascending' | 'descending' }[]; touches: number[] };
}
const fixture = JSON.parse(readFileSync(new URL('../fixtures/synthetic-roots.json', import.meta.url), 'utf8'));
const cases: Case[] = fixture.cases;
const byId = (id: string) => cases.find((c) => c.id === id)!;

const GATE_MS = 1000; // synthetic roots must agree within 1 second (REQ-002.4)

function altOf(c: Case): (t: number) => number {
	const fn = c.fn;
	if (fn.type === 'sine') {
		const w = (2 * Math.PI) / fn.periodMs;
		return (t) => fn.B + fn.A * Math.sin(w * (t - fn.originMs) + fn.phase0Rad);
	}
	return (t) => c.thresholdDeg + fn.peakOverThresholdDeg - fn.curvatureDegPerMin2 * ((t - fn.centerMs) / 60_000) ** 2;
}
const solve = (c: Case, opts?: { sampleMs?: number }) =>
	solveEvents(altOf(c), c.windowStartMs, c.windowEndMs, ['center-geometric'], opts);

/** Independent oracle: sample every second and interpolate linearly across each sign change. */
function oracleRoots(f: (t: number) => number, start: number, end: number): number[] {
	const out: number[] = [];
	let tPrev = start;
	let vPrev = f(tPrev);
	for (let t = start + 1000; t < end; t += 1000) {
		const v = f(t);
		if (vPrev > 0 !== v > 0) out.push(tPrev + (1000 * vPrev) / (vPrev - v));
		tPrev = t;
		vPrev = v;
	}
	return out;
}

describe('synthetic fixture', () => {
	it('is_well_formed', () => {
		expect(validateFixture(fixture)).toEqual([]);
		expect(cases.length).toBeGreaterThanOrEqual(7);
	});
});

describe('solveEvents on analytic altitude functions', () => {
	for (const c of cases) {
		it(`${c.id}_matches_the_exact_roots_and_touches`, () => {
			const { events, topology } = solve(c);
			const crossings = events.filter((e) => e.category === 'crossing');
			const touches = events.filter((e) => e.category === 'touch');

			// Topology first (design rule 6), then times.
			expect(topology).toBe(
				[...c.expected.roots.map((r) => ({ t: r.instantUtcMs, s: `center-geometric:${r.direction}` })), ...c.expected.touches.map((t) => ({ t, s: 'center-geometric:stationary' }))]
					.sort((a, b) => a.t - b.t)
					.map((x) => x.s)
					.join(',')
			);
			expect(crossings).toHaveLength(c.expected.roots.length);
			expect(touches).toHaveLength(c.expected.touches.length);
			crossings.forEach((e, i) => {
				expect(e.direction).toBe(c.expected.roots[i].direction);
				expect(Math.abs(e.instantUtcMs - c.expected.roots[i].instantUtcMs)).toBeLessThan(GATE_MS);
			});
			touches.forEach((e, i) => {
				expect(e.direction).toBe('stationary');
				expect(Math.abs(e.instantUtcMs - c.expected.touches[i])).toBeLessThan(GATE_MS);
			});
		});
	}

	it('agrees_with_a_one_second_sampling_oracle_on_the_sine_cases', () => {
		for (const id of ['sine-two-days', 'sine-shallow-crossing']) {
			const c = byId(id);
			const oracle = oracleRoots((t) => altOf(c)(t) - c.thresholdDeg, c.windowStartMs, c.windowEndMs);
			const found = solve(c).events.filter((e) => e.category === 'crossing');
			expect(found.map((e) => e.direction)).toHaveLength(oracle.length);
			found.forEach((e, i) => expect(Math.abs(e.instantUtcMs - oracle[i])).toBeLessThan(2000));
		}
	});

	it('finds_a_pair_narrower_than_the_sample_step_that_a_plain_sign_scan_misses', () => {
		const c = byId('parabola-narrow-pair');
		const centre = (c.fn as Extract<Fn, { type: 'parabola' }>).centerMs;
		// Samples at -31, -22, -13, -4, +5, ... minutes from the peak: none falls inside the +-3.16 minute pair.
		const start = centre - 31 * 60_000;
		const end = centre + 31 * 60_000;
		const f = (t: number) => altOf(c)(t) - c.thresholdDeg;
		expect(findRoot(f, start, end, 9 * 60_000, 100)).toEqual([]);
		const { events } = solveEvents(altOf(c), start, end, ['center-geometric'], { sampleMs: 9 * 60_000 });
		expect(events.map((e) => e.direction)).toEqual(['ascending', 'descending']);
	});

	it('finds_a_tangency_that_sits_at_the_end_of_the_row_and_leaves_it_out_of_the_next_row', () => {
		const c = byId('parabola-tangent');
		const centre = (c.fn as Extract<Fn, { type: 'parabola' }>).centerMs;
		const atEnd = solveEvents(altOf(c), centre - 3_600_000, centre + 1000, ['center-geometric']);
		expect(atEnd.events.map((e) => e.category)).toEqual(['touch']);
		const next = solveEvents(altOf(c), centre + 1000, centre + 3_600_000, ['center-geometric']);
		expect(next.events).toEqual([]);
	});

	it('puts_a_root_on_a_row_boundary_in_exactly_one_of_two_adjacent_rows', () => {
		const c = byId('sine-two-days');
		// Splits 1 s either side of a root (10x the 100 ms solver tolerance): each root lands in exactly one row.
		// A root closer to the boundary than the tolerance can land in both rows (T-016 rows must handle that).
		for (const offsetMs of [-1000, 1000]) {
			const split = c.expected.roots[1].instantUtcMs + offsetMs;
			const left = solveEvents(altOf(c), c.windowStartMs, split, ['center-geometric']).events;
			const right = solveEvents(altOf(c), split, c.windowEndMs, ['center-geometric']).events;
			expect(left.length + right.length).toBe(c.expected.roots.length);
			expect(left.every((e) => e.instantUtcMs < split) && right.every((e) => e.instantUtcMs >= split)).toBe(true);
		}
	});

	it('marks_slow_crossings_grazing_with_a_residual_and_an_uncertainty_and_fast_ones_ok', () => {
		const shallow = solve(byId('sine-shallow-crossing')).events;
		expect(shallow).toHaveLength(2);
		for (const e of shallow) {
			expect(e.quality).toBe('grazing');
			expect(e.altitudeResidualDeg).toBeDefined();
			expect(Math.abs(e.altitudeResidualDeg as number)).toBeLessThan(0.001);
			// rate < 0.05 deg/min, so uncertainty = modelError / rate exceeds modelError / 0.05 per minute.
			expect(e.uncertaintyMs as number).toBeGreaterThan((horizon.modelErrorDeg / GRAZING_RATE_DEG_PER_MIN) * 60_000);
		}
		for (const e of solve(byId('sine-two-days')).events) {
			expect(e.quality).toBe('ok');
			expect(e.uncertaintyMs).toBeUndefined();
		}
	});

	it('gives_a_touch_a_finite_uncertainty_from_curvature_and_a_residual_inside_the_touch_band', () => {
		const touch = solve(byId('parabola-inside-touch-band')).events[0];
		expect(touch.category).toBe('touch');
		expect(touch.quality).toBe('grazing');
		expect(touch.altitudeResidualDeg).toBeCloseTo(0.003, 6);
		expect(Number.isFinite(touch.uncertaintyMs)).toBe(true);
		expect(touch.uncertaintyMs as number).toBeGreaterThan(0);
	});

	it('orders_events_for_several_thresholds_by_time_and_assigns_ids_and_order', () => {
		// A full day of a sine from +40 to -40 degrees: each threshold is crossed twice.
		const f = (t: number) => 40 * Math.sin((2 * Math.PI * (t - 1_000_000)) / 86_400_000);
		const ids: ThresholdId[] = ['rise-set', 'civil', 'nautical', 'astronomical'];
		const { events, topology } = solveEvents(f, 1_000_000, 1_000_000 + 86_400_000, ids);
		expect(events).toHaveLength(8);
		expect(events.map((e) => e.order)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
		expect(topology.split(',')).toEqual([
			'rise-set:descending', 'civil:descending', 'nautical:descending', 'astronomical:descending',
			'astronomical:ascending', 'nautical:ascending', 'civil:ascending', 'rise-set:ascending'
		]);
		for (const e of events) {
			const exact = Math.asin(THRESHOLDS[e.threshold as ThresholdId] / 40); // radians from the sine's zero
			const w = (2 * Math.PI) / 86_400_000;
			const candidates = [exact / w, (Math.PI - exact) / w, (2 * Math.PI + exact) / w].map((x) => x + 1_000_000);
			expect(Math.min(...candidates.map((x) => Math.abs(x - e.instantUtcMs)))).toBeLessThan(GATE_MS);
			expect(e.id).toBe(`${e.threshold}:${Math.round(e.instantUtcMs)}`);
		}
	});
});

describe('brent and findRoot', () => {
	it('refine_a_bracket_to_the_requested_tolerance', () => {
		const root = brent((x) => x * x * x - 2, 0, 5, 1e-9);
		expect(root).toBeCloseTo(Math.cbrt(2), 8);
	});

	it('reject_a_bracket_without_a_sign_change', () => {
		expect(() => brent((x) => x * x + 1, -1, 1, 1)).toThrow(RangeError);
	});

	it('find_every_sine_root_with_a_plain_scan', () => {
		const c = byId('sine-two-days');
		const roots = findRoot((t) => altOf(c)(t) - c.thresholdDeg, c.windowStartMs, c.windowEndMs, 600_000, 100);
		expect(roots).toHaveLength(c.expected.roots.length);
		roots.forEach((r, i) => expect(Math.abs(r - c.expected.roots[i].instantUtcMs)).toBeLessThan(GATE_MS));
	});
});
