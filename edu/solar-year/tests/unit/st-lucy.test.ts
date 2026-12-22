import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildRows, type DayRow } from '#lib/model/rows.ts';
import { createEarthProvider } from '#lib/provider/earth.ts';

interface Case {
	date: string;
	latitudeDeg: number;
	longitudeEastDeg: number;
	reference: { phen: string; time: string | null }[];
}
const cases: Case[] = JSON.parse(readFileSync(new URL('../fixtures/usno-st-lucy.json', import.meta.url), 'utf8')).cases;
const provider = createEarthProvider();
const GATE_MS = 120_000;

// The model day is a UTC row, like the USNO reference (tz=0).
const rows: DayRow[] = buildRows(provider, cases[0], { kind: 'earth-utc' }, cases[0].date, cases.length);
const at = (c: Case, phen: string) => {
	const t = c.reference.find((r) => r.phen === phen)?.time;
	return t ? Date.parse(`${c.date}T${t}:00Z`) : NaN;
};
const modelOf = (row: DayRow, dir: 'ascending' | 'descending') =>
	row.events.find((e) => e.category === 'crossing' && e.threshold === 'rise-set' && e.direction === dir)?.instantUtcMs as number;

interface Day {
	date: string;
	riseRef: number;
	setRef: number;
	riseModel: number;
	setModel: number;
	dayRefS: number;
	dayModelS: number;
}
const days: Day[] = cases.map((c, i) => ({
	date: c.date,
	riseRef: at(c, 'Rise'),
	setRef: at(c, 'Set'),
	riseModel: modelOf(rows[i], 'ascending'),
	setModel: modelOf(rows[i], 'descending'),
	dayRefS: (at(c, 'Set') - at(c, 'Rise')) / 1000,
	dayModelS: rows[i].daylightS
}));
const minutesOfDay = (ms: number) => (ms % 86_400_000) / 60_000;

describe('St Lucy window at Pribram, 1 December 2026 to 6 January 2027', () => {
	it('covers_37_days_each_with_a_sunrise_and_a_sunset_in_the_reference_and_the_model', () => {
		expect(days).toHaveLength(37);
		expect(days[0].date).toBe('2026-12-01');
		expect(days[36].date).toBe('2027-01-06');
		for (const d of days) {
			expect(Number.isFinite(d.riseRef) && Number.isFinite(d.setRef), d.date).toBe(true);
			expect(Number.isFinite(d.riseModel) && Number.isFinite(d.setModel), d.date).toBe(true);
		}
		expect(rows.every((r) => r.status === 'ok')).toBe(true);
	});

	it('matches_every_days_sunrise_sunset_and_daylight_within_2_minutes', () => {
		let worst = 0;
		for (const d of days) {
			const dr = Math.abs(d.riseModel - d.riseRef);
			const ds = Math.abs(d.setModel - d.setRef);
			const dd = Math.abs(d.dayModelS * 1000 - d.dayRefS * 1000);
			worst = Math.max(worst, dr, ds, dd);
			expect(dr, `${d.date} sunrise`).toBeLessThanOrEqual(GATE_MS);
			expect(ds, `${d.date} sunset`).toBeLessThanOrEqual(GATE_MS);
			expect(dd, `${d.date} daylight`).toBeLessThanOrEqual(GATE_MS);
		}
		console.log(`St Lucy window: worst difference ${(worst / 1000).toFixed(1)} s over ${days.length} days`);
	});

	/**
	 * The model picks its extreme day. The pick matches when the reference value for that day is within 2 minutes of the
	 * reference's own extreme value (the minute-rounded reference can tie across several days near an extremum).
	 */
	const pickMatches = (best: 'min' | 'max', ref: (d: Day) => number, model: (d: Day) => number) => {
		const refValues = days.map(ref);
		const refBest = best === 'min' ? Math.min(...refValues) : Math.max(...refValues);
		const modelValues = days.map(model);
		const modelBest = best === 'min' ? Math.min(...modelValues) : Math.max(...modelValues);
		const day = days[modelValues.indexOf(modelBest)];
		return { day, gapMin: Math.abs(ref(day) - refBest) };
	};

	it('finds_the_earliest_sunset_on_a_day_whose_reference_sunset_is_within_2_minutes_of_the_reference_earliest', () => {
		const m = pickMatches('min', (d) => minutesOfDay(d.setRef), (d) => minutesOfDay(d.setModel));
		console.log(`earliest sunset: model ${m.day.date}, reference gap ${m.gapMin.toFixed(1)} min`);
		expect(m.gapMin).toBeLessThanOrEqual(2);
	});

	it('finds_the_shortest_daylight_on_a_day_whose_reference_daylight_is_within_2_minutes_of_the_reference_shortest', () => {
		const m = pickMatches('min', (d) => d.dayRefS / 60, (d) => d.dayModelS / 60);
		console.log(`shortest daylight: model ${m.day.date}, reference gap ${m.gapMin.toFixed(2)} min`);
		expect(m.gapMin).toBeLessThanOrEqual(2);
	});

	it('finds_the_latest_sunrise_on_a_day_whose_reference_sunrise_is_within_2_minutes_of_the_reference_latest', () => {
		const m = pickMatches('max', (d) => minutesOfDay(d.riseRef), (d) => minutesOfDay(d.riseModel));
		console.log(`latest sunrise: model ${m.day.date}, reference gap ${m.gapMin.toFixed(1)} min`);
		expect(m.gapMin).toBeLessThanOrEqual(2);
	});

	it('has_the_three_extremes_in_the_order_the_saying_implies', () => {
		const earliestSet = days.reduce((a, d) => (minutesOfDay(d.setModel) < minutesOfDay(a.setModel) ? d : a));
		const shortest = days.reduce((a, d) => (d.dayModelS < a.dayModelS ? d : a));
		const latestRise = days.reduce((a, d) => (minutesOfDay(d.riseModel) > minutesOfDay(a.riseModel) ? d : a));
		// Earliest sunset comes in mid December, the shortest day at the solstice, the latest sunrise in early January.
		expect(earliestSet.date < shortest.date).toBe(true);
		expect(shortest.date < latestRise.date).toBe(true);
		expect(shortest.date).toMatch(/^2026-12-2[0-2]$/);
	});
});
