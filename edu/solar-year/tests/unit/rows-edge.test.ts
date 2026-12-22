import { describe, expect, it } from 'vitest';
import { buildRows, type DayRow } from '#lib/model/rows.ts';
import { createEarthProvider, type SunProvider } from '#lib/provider/earth.ts';

const provider = createEarthProvider();
const utc = { kind: 'earth-utc' } as const;
const day = (o: Parameters<typeof buildRows>[1], date: string, clock: Parameters<typeof buildRows>[2] = utc): DayRow => buildRows(provider, o, clock, date, 1)[0];
const hoursOf = (r: DayRow) => r.daylightS / 3600;
const transits = (r: DayRow) => r.events.filter((e) => e.category === 'upper-transit');
const crossings = (r: DayRow) => r.events.filter((e) => e.category === 'crossing' && e.threshold === 'rise-set');

describe('the exact poles', () => {
	const north = { latitudeDeg: 90, longitudeEastDeg: 0 };
	const south = { latitudeDeg: -90, longitudeEastDeg: 0 };

	it('says_the_meridian_is_ambiguous_keeps_the_interval_evidence_and_invents_no_transit', () => {
		const r = day(north, '2026-06-21');
		expect(r.status).toBe('polar-meridian-ambiguous');
		expect(r.reason).toContain('continuous-light');
		expect(r.intervals.map((i) => i.band)).toEqual(['daylight']);
		expect(transits(r)).toHaveLength(0);
	});

	it('reports_continuous_light_and_darkness_once_a_pole_meridian_is_stated', () => {
		expect(day({ ...north, poleMeridianEastDeg: 0 }, '2026-06-21').status).toBe('continuous-light');
		expect(day({ ...north, poleMeridianEastDeg: 0 }, '2026-12-21').status).toBe('continuous-dark');
		expect(day({ ...south, poleMeridianEastDeg: 0 }, '2026-12-21').status).toBe('continuous-light');
		expect(day({ ...south, poleMeridianEastDeg: 0 }, '2026-06-21').status).toBe('continuous-dark');
		expect(transits(day({ ...north, poleMeridianEastDeg: 0 }, '2026-06-21'))).toHaveLength(1);
	});

	it('shows_the_one_sunrise_of_the_polar_year_as_a_transition_with_the_other_half_in_a_neighbouring_row', () => {
		const rows = buildRows(provider, { ...north, poleMeridianEastDeg: 0 }, utc, '2026-03-14', 14);
		const withRise = rows.filter((r) => crossings(r).length > 0);
		expect(withRise).toHaveLength(1);
		expect(withRise[0].status).toBe('transition-outside-row');
		expect(crossings(withRise[0])[0].direction).toBe('ascending');
		expect(withRise[0].reason).toContain('sunset');
	});
});

describe('the polar circles', () => {
	it('keeps_the_Sun_up_all_day_at_the_Arctic_circle_at_the_June_solstice', () => {
		expect(day({ latitudeDeg: 66.5667, longitudeEastDeg: 0 }, '2026-06-21').status).toBe('continuous-light');
	});

	it('gives_a_short_but_real_day_at_the_Antarctic_circle_at_the_June_solstice_and_the_Arctic_circle_in_December', () => {
		for (const [lat, date] of [[-66.5667, '2026-06-21'], [66.5667, '2026-12-21']] as const) {
			const r = day({ latitudeDeg: lat, longitudeEastDeg: 0 }, date);
			expect(r.status, `${lat} ${date}`).toBe('ok');
			expect(hoursOf(r)).toBeGreaterThan(1.5);
			expect(hoursOf(r)).toBeLessThan(3);
		}
	});

	it('reports_continuous_light_and_continuous_dark_at_Tromso_in_midsummer_and_midwinter', () => {
		const tromso = { latitudeDeg: 69.65, longitudeEastDeg: 18.96 };
		expect(day(tromso, '2026-06-21').status).toBe('continuous-light');
		expect(day(tromso, '2026-12-21').status).toBe('continuous-dark');
	});
});

describe('the equator and the southern hemisphere', () => {
	it('gives_the_equator_about_12_hours_and_7_minutes_at_the_March_equinox', () => {
		const r = day({ latitudeDeg: 0, longitudeEastDeg: 15 }, '2026-03-20');
		expect(r.status).toBe('ok');
		expect(r.daylightS).toBeGreaterThan(43_300);
		expect(r.daylightS).toBeLessThan(44_000);
	});

	it('gives_Melbourne_a_longer_day_in_December_than_in_June', () => {
		const melbourne = { latitudeDeg: -37.81, longitudeEastDeg: 144.96 };
		const clock = { kind: 'civil', zoneId: 'Australia/Melbourne' } as const;
		const dec = buildRows(provider, melbourne, clock, '2026-12-14', 5);
		const jun = buildRows(provider, melbourne, clock, '2026-06-14', 5);
		expect(dec.every((r) => r.status === 'ok' && hoursOf(r) > 14)).toBe(true);
		expect(jun.every((r) => r.status === 'ok' && hoursOf(r) < 10)).toBe(true);
	});
});

describe('no astronomical darkness', () => {
	const pribram = { latitudeDeg: 49.69, longitudeEastDeg: 14.01 };
	it('is_reported_at_Pribram_in_June_although_the_Sun_sets', () => {
		const r = day(pribram, '2026-06-21');
		expect(r.status).toBe('ok');
		expect(crossings(r)).toHaveLength(2);
		expect(r.noAstronomicalDarkness).toBe(true);
		expect(r.intervals.some((i) => i.band === 'night')).toBe(false);
	});

	it('is_absent_in_December_when_the_Sun_goes_below_18_degrees', () => {
		const r = day(pribram, '2026-12-21');
		expect(r.noAstronomicalDarkness).toBeUndefined();
		expect(r.intervals.some((i) => i.band === 'night')).toBe(true);
	});
});

/** A Sun at a fixed declination whose hour angle is exactly 15 degrees per UTC hour: tangencies fall at exact instants. */
function fixedSun(decDeg: number): SunProvider {
	return {
		id: 'fixed-declination-test-sun',
		coverage: { fromMs: Date.UTC(2000, 0, 1), toMs: Date.UTC(2051, 0, 1) },
		sun: () => ({ raHours: 0, decDeg, distanceAu: 1 }),
		eclipticLongitudeDeg: () => 0,
		gastHours: (t) => (((t / 3_600_000) % 24) + 24) % 24
	};
}
// The lowest altitude is latitude + declination - 90. With declination 20 this latitude puts it at -0.8353, which is 0.002
// degrees under the rise and set altitude of -0.8333: inside the 0.005 touch band, so the Sun touches the threshold and never crosses it.
const TOUCH_LATITUDE = 90 - 20 - 0.8333 - 0.002;

describe('tangencies', () => {
	const start = Date.UTC(2026, 5, 1);
	const rowsAt = (lon: number) => buildRows(fixedSun(20), { latitudeDeg: TOUCH_LATITUDE, longitudeEastDeg: lon }, utc, '2026-06-01', 2);

	it('reports_a_touch_in_mid_row_and_invents_no_sunrise_or_sunset', () => {
		// Lowest point at hour angle 12 h: with longitude 0 that is 12:00 UTC.
		const [r] = rowsAt(0);
		expect(r.status).toBe('touch');
		expect(crossings(r)).toHaveLength(0);
		expect(r.events.filter((e) => e.category === 'touch')).toHaveLength(1);
		expect(r.intervals.map((i) => i.band)).toEqual(['daylight']);
		expect(r.events.find((e) => e.category === 'touch')!.quality).toBe('grazing');
	});

	// The tangency recurs every day. Placed 1 s from midnight it sits at a row edge every time: each row must own exactly one,
	// the one inside its half-open span, never none (lost at the edge) and never two (counted by both rows).
	const touchesOf = (r: DayRow) => r.events.filter((e) => e.category === 'touch');

	it('gives_each_row_its_own_tangency_when_it_falls_one_second_before_midnight', () => {
		const rows = buildRows(fixedSun(20), { latitudeDeg: TOUCH_LATITUDE, longitudeEastDeg: -180 + 15 / 3600 }, utc, '2026-06-01', 3);
		expect(rows.map((r) => touchesOf(r).length)).toEqual([1, 1, 1]);
		rows.forEach((r) => {
			expect(r.status).toBe('touch');
			expect(Math.abs(touchesOf(r)[0].instantUtcMs - (r.endMs - 1000))).toBeLessThan(1500);
		});
		expect(rows[0].endMs).toBe(start + 86_400_000);
	});

	it('gives_each_row_its_own_tangency_when_it_falls_one_second_after_midnight', () => {
		const rows = buildRows(fixedSun(20), { latitudeDeg: TOUCH_LATITUDE, longitudeEastDeg: 180 - 15 / 3600 }, utc, '2026-06-01', 3);
		expect(rows.map((r) => touchesOf(r).length)).toEqual([1, 1, 1]);
		rows.forEach((r) => {
			expect(r.status).toBe('touch');
			expect(Math.abs(touchesOf(r)[0].instantUtcMs - (r.startMs + 1000))).toBeLessThan(1500);
		});
	});
});

describe('rows with no figures', () => {
	const pribram = { latitudeDeg: 49.69, longitudeEastDeg: 14.01 };

	it('marks_the_skipped_calendar_day_in_Pacific_Apia_with_no_intervals_and_no_delta', () => {
		const apia = { latitudeDeg: -13.83, longitudeEastDeg: -171.75 };
		const rows = buildRows(provider, apia, { kind: 'civil', zoneId: 'Pacific/Apia' }, '2011-12-29', 3);
		const skipped = rows[1];
		expect(skipped.status).toBe('skipped-date');
		expect(skipped.reason).toBeTruthy();
		expect(skipped.intervals).toEqual([]);
		expect(skipped.events).toEqual([]);
		expect(skipped.daylightS).toBe(0);
		expect(skipped.elapsedS).toBe(0);
		expect(rows[2].deltaDaylightS).toBeNull();
		expect(rows[2].status).toBe('ok');
	});

	it('gives_rows_outside_the_covered_years_no_intervals_and_never_an_extrapolation', () => {
		const end = buildRows(provider, pribram, utc, '2050-12-30', 4);
		expect(end.map((r) => r.status)).toEqual(['ok', 'ok', 'out-of-coverage', 'out-of-coverage']);
		expect(end[2].intervals).toEqual([]);
		expect(end[2].reason).toBeTruthy();
		expect(buildRows(provider, pribram, utc, '1999-12-31', 1)[0].status).toBe('out-of-coverage');
		// A +01:00 row of 1 January 2000 starts at 23:00 UTC on 31 December 1999, before the covered span.
		expect(buildRows(provider, pribram, { kind: 'fixed-offset', offsetMinutes: 60 }, '2000-01-01', 1)[0].status).toBe('out-of-coverage');
	});

	it('reports_an_unavailable_computation_with_its_reason_for_an_invalid_observer', () => {
		for (const lat of [NaN, 91, -Infinity]) {
			const [r] = buildRows(provider, { latitudeDeg: lat, longitudeEastDeg: 0 }, utc, '2026-06-21', 1);
			expect(r.status, String(lat)).toBe('unavailable');
			expect(r.reason).toContain('not a valid number');
			expect(r.intervals).toEqual([]);
		}
		expect(buildRows(provider, { latitudeDeg: 0, longitudeEastDeg: NaN }, utc, '2026-06-21', 1)[0].status).toBe('unavailable');
	});

	it('reports_a_provider_that_throws_as_an_unavailable_row_with_the_cause', () => {
		const broken: SunProvider = {
			...provider,
			sun: () => {
				throw new Error('ephemeris offline');
			}
		};
		const [r] = buildRows(broken, pribram, utc, '2026-06-21', 1);
		expect(r.status).toBe('unavailable');
		expect(r.reason).toContain('ephemeris offline');
	});
});
