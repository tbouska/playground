import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { equationOfTimeMin, solarNoon } from '#lib/model/noon.ts';
import { sunAltAz } from '#lib/model/geometry.ts';
import { createEarthProvider } from '#lib/provider/earth.ts';

const read = (name: string) => JSON.parse(readFileSync(new URL(`../fixtures/${name}`, import.meta.url), 'utf8'));
const usno: { id: string; siteId: string; latitudeDeg: number; longitudeEastDeg: number; date: string; reference: { phen: string; time: string | null }[] }[] =
	read('usno-events.json').cases;
const eot: { kind: string; instantUtcMs: number; equationOfTimeMin: number }[] = read('usno-eot-seasons.json').cases.filter(
	(c: { kind: string }) => c.kind === 'eot'
);
const provider = createEarthProvider();
const MS_PER_MIN = 60_000;

describe('solarNoon upper transit against USNO', () => {
	it('lands_within_1_minute_of_every_USNO_upper_transit', () => {
		let worst = 0;
		let n = 0;
		for (const c of usno) {
			const ref = c.reference.find((r) => r.phen === 'Upper Transit' && r.time);
			if (!ref) continue;
			const day = Date.parse(`${c.date}T00:00:00Z`);
			const refMs = Date.parse(`${c.date}T${ref.time}:00Z`);
			const noon = solarNoon(provider, c, day);
			expect(noon.transitMs, c.id).not.toBeNull();
			const dt = Math.abs((noon.transitMs as number) - refMs);
			worst = Math.max(worst, dt);
			n++;
			expect(dt, c.id).toBeLessThanOrEqual(MS_PER_MIN);
		}
		console.log(`upper transit: ${n} cases, worst difference ${(worst / 1000).toFixed(1)} s`);
		expect(n).toBeGreaterThan(150);
	});

	it('puts_the_Sun_at_hour_angle_zero_at_the_transit', () => {
		const c = usno[0];
		const noon = solarNoon(provider, c, Date.parse(`${c.date}T00:00:00Z`));
		expect(Math.abs(sunAltAz(provider, c, noon.transitMs as number).hourAngleHours)).toBeLessThan(1e-4);
	});

	it('returns_no_transit_when_none_falls_in_the_24_hours_and_still_gives_the_equation_of_time', () => {
		// In December a solar day is about 24 h + 29 s, so a window that starts 1 s after a transit ends before the next one.
		const o = { latitudeDeg: 49.69, longitudeEastDeg: 14.01 };
		const first = solarNoon(provider, o, Date.parse('2026-12-13T00:00:00Z'));
		const none = solarNoon(provider, o, (first.transitMs as number) + 1000);
		expect(none.transitMs).toBeNull();
		expect(none.maxAltitudeMs).toBeNull();
		expect(none.maxAltitudeDeg).toBeNull();
		expect(none.equationOfTimeMin).toBeGreaterThan(-15);
		expect(none.equationOfTimeMin).toBeLessThan(17);
	});
});

describe('equationOfTimeMin against Horizons apparent solar time', () => {
	it('agrees_with_the_reference_within_3_seconds_on_all_120_dates', () => {
		let worst = 0;
		for (const c of eot) {
			const d = Math.abs(equationOfTimeMin(provider, c.instantUtcMs) - c.equationOfTimeMin);
			worst = Math.max(worst, d);
			expect(d, new Date(c.instantUtcMs).toISOString()).toBeLessThan(0.05);
		}
		console.log(`equation of time: ${eot.length} cases, worst difference ${(worst * 60).toFixed(2)} s`);
		expect(eot).toHaveLength(120);
	});

	it('shows_the_known_extremes', () => {
		expect(equationOfTimeMin(provider, Date.parse('2026-02-11T12:00:00Z'))).toBeCloseTo(-14.2, 0);
		expect(equationOfTimeMin(provider, Date.parse('2026-11-03T12:00:00Z'))).toBeCloseTo(16.4, 0);
	});
});

describe('noon clock time against 720 - E - 4 x longitude + offset', () => {
	it('matches_to_1_minute_for_every_comparison_place_and_a_chosen_offset', () => {
		const places = new Set(usno.map((c) => c.siteId));
		expect(places.size).toBeGreaterThanOrEqual(6);
		let checked = 0;
		for (const c of usno.filter((x) => x.date.startsWith('2026'))) {
			for (const offsetMin of [0, 60, 345]) {
				const day = Date.parse(`${c.date}T00:00:00Z`);
				const noon = solarNoon(provider, c, day);
				if (noon.transitMs === null) continue;
				const formula = 720 - noon.equationOfTimeMin - 4 * c.longitudeEastDeg + offsetMin;
				const actual = (noon.transitMs - day) / MS_PER_MIN + offsetMin;
				expect(Math.abs(formula - actual), `${c.id} offset ${offsetMin}`).toBeLessThan(1);
				checked++;
			}
		}
		expect(checked).toBeGreaterThan(30);
	});
});

describe('maximum altitude is separate from the transit', () => {
	it('is_never_lower_than_the_altitude_at_the_transit', () => {
		for (const c of usno) {
			const noon = solarNoon(provider, c, Date.parse(`${c.date}T00:00:00Z`));
			if (noon.transitMs === null) continue;
			const atTransit = sunAltAz(provider, c, noon.transitMs).altitudeDeg;
			expect(noon.maxAltitudeDeg as number, c.id).toBeGreaterThanOrEqual(atTransit - 1e-5); // a flat peak (equator at an equinox) is resolved only to the 100 ms search tolerance
		}
	});

	it('differs_visibly_from_the_transit_where_the_declination_changes_fast_at_high_latitude', () => {
		const o = { latitudeDeg: 69.65, longitudeEastDeg: 18.96 }; // Tromso, near the March equinox
		const noon = solarNoon(provider, o, Date.parse('2026-03-20T00:00:00Z'));
		const gap = Math.abs((noon.maxAltitudeMs as number) - (noon.transitMs as number));
		console.log(`Tromso 2026-03-20: maximum altitude ${(gap / 1000).toFixed(1)} s from the transit`);
		expect(gap).toBeGreaterThan(20_000);
		expect(gap).toBeLessThan(30 * MS_PER_MIN);
	});
});
