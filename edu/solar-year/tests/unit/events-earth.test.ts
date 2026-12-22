import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import horizon from '#lib/data/horizon.json';
import { solveEvents, GRAZING_RATE_DEG_PER_MIN, THRESHOLDS, type SolarEvent, type ThresholdId } from '#lib/model/events.ts';
import { sunAltAz } from '#lib/model/geometry.ts';
import { createEarthProvider } from '#lib/provider/earth.ts';

interface UsnoCase {
	id: string;
	siteId: string;
	latitudeDeg: number;
	longitudeEastDeg: number;
	date: string;
	reference: { phen: string; time: string | null }[];
}
const fixture = JSON.parse(readFileSync(new URL('../fixtures/usno-events.json', import.meta.url), 'utf8'));
const cases: UsnoCase[] = fixture.cases;
const provider = createEarthProvider();

const MS_PER_MIN = 60_000;
const GATE_MS = 2 * MS_PER_MIN; // REQ-002.4 for crossings with a rate of at least 0.05 deg per minute
const REF_ROUNDING_MS = 30_000; // USNO reports whole minutes: up to half a minute of rounding in each reference
const THRESHOLD_IDS: ThresholdId[] = ['rise-set', 'civil'];

const PHEN: Record<string, { threshold: ThresholdId; direction: 'ascending' | 'descending' }> = {
	'Begin Civil Twilight': { threshold: 'civil', direction: 'ascending' },
	Rise: { threshold: 'rise-set', direction: 'ascending' },
	Set: { threshold: 'rise-set', direction: 'descending' },
	'End Civil Twilight': { threshold: 'civil', direction: 'descending' }
};

interface Pair {
	caseId: string;
	phen: string;
	refMs: number;
	event: SolarEvent | undefined;
	rateDegPerMin: number;
}

function run(c: UsnoCase) {
	const alt = (t: number) => sunAltAz(provider, c, t).altitudeDeg;
	const start = Date.parse(`${c.date}T00:00:00Z`);
	const { events } = solveEvents(alt, start, start + 24 * 60 * MS_PER_MIN, THRESHOLD_IDS);
	return { alt, events };
}

const pairs: Pair[] = [];
const extras: string[] = [];
for (const c of cases) {
	const { alt, events } = run(c);
	const matched = new Set<SolarEvent>();
	for (const r of c.reference) {
		const key = PHEN[r.phen];
		if (!key || r.time === null) continue;
		const refMs = Date.parse(`${c.date}T${r.time}:00Z`);
		const same = events.filter((e) => e.threshold === key.threshold && e.direction === key.direction);
		const event = same.sort((a, b) => Math.abs(a.instantUtcMs - refMs) - Math.abs(b.instantUtcMs - refMs))[0];
		if (event) matched.add(event);
		const at = event?.instantUtcMs ?? refMs;
		const rateDegPerMin = Math.abs(alt(at + 10_000) - alt(at - 10_000)) / (20_000 / MS_PER_MIN);
		pairs.push({ caseId: c.id, phen: r.phen, refMs, event, rateDegPerMin });
	}
	for (const e of events) if (!matched.has(e)) extras.push(`${c.id} ${e.threshold}:${e.direction} ${new Date(e.instantUtcMs).toISOString()}`);
}

/** Time error of the model after removing the half-minute rounding of the reference, as altitude. */
function residualDeg(p: Pair): number {
	const dt = Math.abs((p.event as SolarEvent).instantUtcMs - p.refMs);
	return (Math.max(0, dt - REF_ROUNDING_MS) / MS_PER_MIN) * p.rateDegPerMin;
}

describe('Earth rise, set and civil twilight against USNO', () => {
	it('uses_the_documented_thresholds_once', () => {
		expect(THRESHOLDS['rise-set']).toBeCloseTo(-0.8333, 4);
		expect(THRESHOLDS.civil).toBe(-6);
		expect(THRESHOLDS.nautical).toBe(-12);
		expect(THRESHOLDS.astronomical).toBe(-18);
	});

	it('finds_every_timed_reference_event', () => {
		const missing = pairs.filter((p) => !p.event).map((p) => `${p.caseId} ${p.phen}`);
		expect(missing).toEqual([]);
		expect(pairs.length).toBeGreaterThan(600);
	});

	it('finds_no_event_that_USNO_does_not_list', () => {
		expect(extras).toEqual([]);
	});

	it('agrees_within_2_minutes_when_the_altitude_rate_is_at_least_0_05_degrees_per_minute', () => {
		const fast = pairs.filter((p) => p.event && p.rateDegPerMin >= GRAZING_RATE_DEG_PER_MIN);
		let worst = 0;
		for (const p of fast) {
			const dt = Math.abs((p.event as SolarEvent).instantUtcMs - p.refMs);
			worst = Math.max(worst, dt);
			expect(dt, `${p.caseId} ${p.phen}`).toBeLessThanOrEqual(GATE_MS);
			expect((p.event as SolarEvent).quality).toBe('ok');
		}
		console.log(`fast crossings: ${fast.length}, worst time difference ${(worst / 1000).toFixed(1)} s`);
	});

	it('classifies_slow_crossings_as_grazing_and_the_uncertainty_covers_the_reference', () => {
		const slow = pairs.filter((p) => p.event && p.rateDegPerMin < GRAZING_RATE_DEG_PER_MIN);
		for (const p of slow) {
			const e = p.event as SolarEvent;
			expect(e.quality, `${p.caseId} ${p.phen}`).toBe('grazing');
			expect(e.altitudeResidualDeg).toBeDefined();
			expect(Math.abs(e.instantUtcMs - p.refMs), `${p.caseId} ${p.phen}`).toBeLessThanOrEqual((e.uncertaintyMs as number) + REF_ROUNDING_MS);
		}
		console.log(`grazing crossings: ${slow.length}`);
	});

	it('keeps_the_stored_model_error_at_or_above_the_measured_99th_percentile', () => {
		const residuals = pairs.filter((p) => p.event).map(residualDeg).sort((a, b) => a - b);
		const p99 = residuals[Math.min(residuals.length - 1, Math.ceil(0.99 * residuals.length) - 1)];
		console.log(`measured modelErrorDeg (p99 of ${residuals.length} residuals, reference rounding removed): ${p99.toFixed(5)}; max ${residuals[residuals.length - 1].toFixed(5)}; stored ${horizon.modelErrorDeg}`);
		expect(horizon.modelErrorDeg).toBeGreaterThanOrEqual(p99);
		// A stored value far above the measurement would widen every grazing interval for no reason.
		expect(horizon.modelErrorDeg).toBeLessThanOrEqual(Math.max(p99 * 3, 0.005));
	});
});
