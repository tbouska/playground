import { describe, expect, it } from 'vitest';
import { THRESHOLDS } from '#lib/model/events.ts';
import { sunAltAz } from '#lib/model/geometry.ts';
import { bandOf, buildRows } from '#lib/model/rows.ts';
import { createEarthProvider } from '#lib/provider/earth.ts';

const provider = createEarthProvider();
const pribram = { latitudeDeg: 49.69, longitudeEastDeg: 14.01 };
const melbourne = { latitudeDeg: -37.81, longitudeEastDeg: 144.96 };
const prague = { kind: 'civil', zoneId: 'Europe/Prague' } as const;
const utc = { kind: 'earth-utc' } as const;

/** Independent oracle: count the minutes with the Sun above the rise and set altitude. */
function oracleDaylightS(o: { latitudeDeg: number; longitudeEastDeg: number }, fromMs: number, toMs: number): number {
	let s = 0;
	for (let t = fromMs; t < toMs; t += 60_000) if (sunAltAz(provider, o, t + 30_000).altitudeDeg > THRESHOLDS['rise-set']) s += 60;
	return s;
}

describe('rows on clocks with a change', () => {
	it('gives_the_Prague_spring_row_23_hours_and_two_offsets', () => {
		const rows = buildRows(provider, pribram, prague, '2026-03-28', 3);
		expect(rows.map((r) => r.elapsedS / 3600)).toEqual([24, 23, 24]);
		expect(rows[1].utcOffsetsMin).toEqual([60, 120]);
		expect(rows[1].label).toBe('2026-03-29');
	});

	it('gives_the_Prague_autumn_row_25_hours_and_two_offsets', () => {
		const rows = buildRows(provider, pribram, prague, '2026-10-24', 3);
		expect(rows.map((r) => r.elapsedS / 3600)).toEqual([24, 25, 24]);
		expect(rows[1].utcOffsetsMin).toEqual([120, 60]);
	});

	it('keeps_the_rows_end_to_end_with_no_gap_and_no_overlap', () => {
		const rows = buildRows(provider, pribram, prague, '2026-03-27', 5);
		for (let i = 1; i < rows.length; i++) expect(rows[i].startMs).toBe(rows[i - 1].endMs);
	});
});

describe('intervals', () => {
	it('cover_the_row_without_gaps_and_agree_with_the_altitude_at_their_middle', () => {
		for (const [o, from] of [[pribram, '2026-06-20'], [pribram, '2026-12-20'], [melbourne, '2026-12-13']] as const) {
			for (const row of buildRows(provider, o, prague, from, 3)) {
				expect(row.intervals[0].startMs).toBe(row.startMs);
				expect(row.intervals[row.intervals.length - 1].endMs).toBe(row.endMs);
				row.intervals.forEach((iv, i) => {
					if (i > 0) expect(iv.startMs).toBe(row.intervals[i - 1].endMs);
					expect(iv.endMs).toBeGreaterThan(iv.startMs);
					const mid = (iv.startMs + iv.endMs) / 2;
					expect(iv.band, `${row.label} ${new Date(mid).toISOString()}`).toBe(bandOf(sunAltAz(provider, o, mid).altitudeDeg));
				});
			}
		}
	});

	it('start_with_the_carried_in_band_from_the_altitude_at_the_row_start', () => {
		const [row] = buildRows(provider, pribram, utc, '2026-12-13', 1);
		expect(row.intervals[0].band).toBe('night');
		const [melb] = buildRows(provider, melbourne, utc, '2026-12-13', 1);
		expect(melb.intervals[0].band).toBe('daylight'); // 00:00 UTC is 11:00 in Melbourne
	});
});

describe('daylight', () => {
	it('matches_the_USNO_day_length_at_Pribram_on_13_December_2026', () => {
		// USNO: rise 06:53, set 15:03 UTC = 8 h 10 min
		const [row] = buildRows(provider, pribram, prague, '2026-12-13', 1);
		expect(Math.abs(row.daylightS - 29_400)).toBeLessThanOrEqual(120);
	});

	it('sums_a_daylight_interval_that_crosses_midnight_across_the_two_rows_it_touches', () => {
		// Melbourne at +11: daylight runs 18:50 UTC to 09:10 UTC the next day, across the UTC row boundary.
		const rows = buildRows(provider, melbourne, utc, '2026-12-13', 3);
		const crossing = rows[1];
		expect(crossing.intervals[0].band).toBe('daylight');
		expect(crossing.intervals[crossing.intervals.length - 1].band).toBe('daylight');
		expect(crossing.intervals.filter((i) => i.band === 'daylight')).toHaveLength(2);
		const total = rows.reduce((s, r) => s + r.daylightS, 0);
		const oracle = oracleDaylightS(melbourne, rows[0].startMs, rows[2].endMs);
		expect(Math.abs(total - oracle)).toBeLessThanOrEqual(3 * 120);
		expect(Math.abs(crossing.daylightS - oracleDaylightS(melbourne, crossing.startMs, crossing.endMs))).toBeLessThanOrEqual(120);
	});

	it('counts_the_23_and_25_hour_rows_by_their_own_elapsed_time', () => {
		for (const from of ['2026-03-28', '2026-10-24']) {
			const row = buildRows(provider, pribram, prague, from, 3)[1];
			expect(Math.abs(row.daylightS - oracleDaylightS(pribram, row.startMs, row.endMs))).toBeLessThanOrEqual(120);
		}
	});
});

describe('deltas', () => {
	const rows = buildRows(provider, pribram, prague, '2026-12-13', 20);
	it('is_null_on_the_first_row_and_the_signed_difference_to_the_previous_row_after_it', () => {
		expect(rows[0].deltaDaylightS).toBeNull();
		for (let i = 1; i < rows.length; i++) expect(rows[i].deltaDaylightS).toBe(rows[i].daylightS - rows[i - 1].daylightS);
	});

	it('is_negative_before_the_solstice_and_positive_after_it', () => {
		const delta = (label: string) => rows.find((r) => r.label === label)?.deltaDaylightS as number;
		expect(delta('2026-12-15')).toBeLessThan(0);
		expect(delta('2026-12-28')).toBeGreaterThan(0);
		expect(delta('2026-12-28')).toBeLessThan(120);
	});
});

describe('events in a row', () => {
	it('lists_sunrise_sunset_twilight_and_one_upper_transit_in_time_order_with_unique_ids', () => {
		const [row] = buildRows(provider, pribram, utc, '2026-12-13', 1);
		expect(row.events.map((e) => e.order)).toEqual(row.events.map((_, i) => i));
		expect(row.eventIds).toEqual(row.events.map((e) => e.id));
		expect(new Set(row.eventIds).size).toBe(row.eventIds.length);
		for (let i = 1; i < row.events.length; i++) expect(row.events[i].instantUtcMs).toBeGreaterThanOrEqual(row.events[i - 1].instantUtcMs);
		const transits = row.events.filter((e) => e.category === 'upper-transit');
		expect(transits).toHaveLength(1);
		expect(Math.abs(transits[0].instantUtcMs - Date.UTC(2026, 11, 13, 10, 58))).toBeLessThanOrEqual(60_000);
		expect(row.events.filter((e) => e.category === 'crossing').length).toBeGreaterThanOrEqual(4); // civil begin, rise, set, civil end (nautical and astronomical too)
	});

	it('finds_exactly_one_transit_in_each_row_of_the_23_and_25_hour_days', () => {
		for (const from of ['2026-03-28', '2026-10-24']) {
			for (const row of buildRows(provider, pribram, prague, from, 3)) {
				expect(row.events.filter((e) => e.category === 'upper-transit'), row.label).toHaveLength(1);
			}
		}
	});
});
