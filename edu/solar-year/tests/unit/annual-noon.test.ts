import { describe, expect, it } from 'vitest';
import { annualNoonCurve, noonWithin, solarNoon, standardClock } from '#lib/model/noon.ts';
import { createEarthProvider } from '#lib/provider/earth.ts';

const provider = createEarthProvider();
const pribram = { latitudeDeg: 49.69, longitudeEastDeg: 14.01 };
const civil = { kind: 'civil', zoneId: 'Europe/Prague' } as const;
const on = (curve: ReturnType<typeof annualNoonCurve>, date: string) => curve.find((p) => p.dateIso === date)!.clockMinutes!;

describe('the annual noon curve', () => {
	it('shows_the_prague_clock_changes_as_steps_of_one_hour', () => {
		const curve = annualNoonCurve(provider, pribram, civil, 2026);
		expect(curve).toHaveLength(365);
		expect(on(curve, '2026-03-29') - on(curve, '2026-03-28')).toBeGreaterThan(59);
		expect(on(curve, '2026-10-25') - on(curve, '2026-10-24')).toBeLessThan(-59);
	});

	it('has_no_step_on_the_standard_offset_basis', () => {
		const standard = standardClock(civil, 2026);
		expect(standard).toEqual({ kind: 'fixed-offset', offsetMinutes: 60 });
		const curve = annualNoonCurve(provider, pribram, standard, 2026);
		for (let i = 1; i < curve.length; i++) expect(Math.abs(curve[i].clockMinutes! - curve[i - 1].clockMinutes!)).toBeLessThan(1);
	});

	it('agrees_with_the_root_search_for_the_transit_within_a_second', () => {
		const curve = annualNoonCurve(provider, pribram, { kind: 'earth-utc' }, 2026);
		for (const date of ['2026-02-11', '2026-06-21', '2026-11-03', '2026-12-13']) {
			const transit = solarNoon(provider, pribram, Date.parse(date)).transitMs!;
			expect(Math.abs(on(curve, date) - (transit - Date.parse(date)) / 60_000)).toBeLessThan(1 / 60);
		}
	});

	it('reads_twelve_on_the_apparent_solar_clock_every_day', () => {
		expect(new Set(annualNoonCurve(provider, pribram, { kind: 'apparent-solar' }, 2028).map((p) => p.clockMinutes))).toEqual(new Set([720]));
	});

	it('gives_no_value_at_an_exact_pole_without_a_meridian', () => {
		const curve = annualNoonCurve(provider, { latitudeDeg: 90, longitudeEastDeg: 0 }, civil, 2026);
		expect(curve.every((p) => p.clockMinutes === null)).toBe(true);
	});
});

describe('the highest Sun', () => {
	it('is_not_reported_at_a_pole_where_the_altitude_only_climbs_or_falls_around_the_transit', () => {
		const pole = { latitudeDeg: 90, longitudeEastDeg: 0, poleMeridianEastDeg: 0 };
		const noon = noonWithin(provider, pole, Date.UTC(2026, 5, 1), Date.UTC(2026, 5, 2))!;
		expect(noon.maxAltitudeMs).toBeNull();
		expect(noon.maxAltitudeDeg).toBeNull();
		expect(noonWithin(provider, pribram, Date.UTC(2026, 5, 1), Date.UTC(2026, 5, 2))!.maxAltitudeMs).not.toBeNull();
	});
});
