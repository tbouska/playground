import { describe, expect, it } from 'vitest';
import { dayBoundaries, offsetMinutes, resolveLocal, standardOffsetMinutes } from '#lib/clock/civil.ts';

const H = 3_600_000;
const hours = (r: { startMs: number; endMs: number | null }) => ((r.endMs as number) - r.startMs) / H;

describe('time zone data seen by this run', () => {
	it('records_the_tzdata_and_icu_versions', () => {
		console.log(`tzdata ${process.versions.tz}, icu ${process.versions.icu}, node ${process.version}`);
		expect(process.versions.tz).toBeTruthy();
	});
});

describe('offsetMinutes', () => {
	it('reads_standard_and_summer_offsets_and_a_non_hour_offset', () => {
		expect(offsetMinutes('Europe/Prague', Date.UTC(2026, 0, 15))).toBe(60);
		expect(offsetMinutes('Europe/Prague', Date.UTC(2026, 6, 15))).toBe(120);
		expect(offsetMinutes('Asia/Kathmandu', Date.UTC(2026, 0, 15))).toBe(345);
		expect(offsetMinutes('America/St_Johns', Date.UTC(2026, 0, 15))).toBe(-210);
		expect(offsetMinutes('UTC', Date.UTC(2026, 0, 15))).toBe(0);
	});

	it('rejects_an_unknown_zone_instead_of_guessing', () => {
		expect(() => offsetMinutes('Mars/Olympus', 0)).toThrow(RangeError);
	});
});

describe('standardOffsetMinutes', () => {
	it('is_the_smaller_of_the_january_and_july_offsets_in_both_hemispheres', () => {
		expect(standardOffsetMinutes('Europe/Prague', 2026)).toBe(60);
		expect(standardOffsetMinutes('Australia/Sydney', 2026)).toBe(600);
		expect(standardOffsetMinutes('Asia/Kathmandu', 2026)).toBe(345);
		expect(standardOffsetMinutes('Europe/Dublin', 2026)).toBe(0);
	});
});

describe('resolveLocal', () => {
	it('resolves_an_ordinary_wall_time_to_one_instant', () => {
		expect(resolveLocal('Europe/Prague', 2026, 6, 21, 12, 0)).toEqual({ kind: 'ok', instantMs: Date.UTC(2026, 5, 21, 10, 0) });
	});

	it('reports_the_Prague_gap_of_29_March_2026_and_the_first_valid_instant_after_it', () => {
		// 02:00 CET jumps to 03:00 CEST at 01:00 UTC: 02:30 does not exist.
		expect(resolveLocal('Europe/Prague', 2026, 3, 29, 2, 30)).toEqual({ kind: 'gap', nextValidMs: Date.UTC(2026, 2, 29, 1, 0) });
		expect(resolveLocal('Europe/Prague', 2026, 3, 29, 1, 59)).toEqual({ kind: 'ok', instantMs: Date.UTC(2026, 2, 29, 0, 59) });
		expect(resolveLocal('Europe/Prague', 2026, 3, 29, 3, 0)).toEqual({ kind: 'ok', instantMs: Date.UTC(2026, 2, 29, 1, 0) });
	});

	it('reports_the_Prague_fold_of_25_October_2026_with_both_instants', () => {
		// 03:00 CEST falls back to 02:00 CET at 01:00 UTC: 02:30 happens twice.
		expect(resolveLocal('Europe/Prague', 2026, 10, 25, 2, 30)).toEqual({
			kind: 'fold',
			firstMs: Date.UTC(2026, 9, 25, 0, 30),
			secondMs: Date.UTC(2026, 9, 25, 1, 30)
		});
	});

	it('reports_a_whole_skipped_day_in_Pacific_Apia_as_a_gap_that_ends_at_the_change', () => {
		expect(resolveLocal('Pacific/Apia', 2011, 12, 30, 12, 0)).toEqual({ kind: 'gap', nextValidMs: Date.UTC(2011, 11, 30, 10, 0) });
	});
});

describe('dayBoundaries', () => {
	it('rolls_UTC_days_over_a_year_end_and_a_leap_day', () => {
		const rows = dayBoundaries({ kind: 'earth-utc' }, '2026-12-31', 3);
		expect(rows.map((r) => r.label)).toEqual(['2026-12-31', '2027-01-01', '2027-01-02']);
		expect(rows.map(hours)).toEqual([24, 24, 24]);
		expect(rows[1].startMs).toBe(Date.UTC(2027, 0, 1));
		expect(dayBoundaries({ kind: 'earth-utc' }, '2028-02-28', 3).map((r) => r.label)).toEqual(['2028-02-28', '2028-02-29', '2028-03-01']);
	});

	it('starts_a_+05:45_day_at_18:15_UTC_the_evening_before', () => {
		for (const clock of [{ kind: 'fixed-offset', offsetMinutes: 345 } as const, { kind: 'civil', zoneId: 'Asia/Kathmandu' } as const]) {
			const [row] = dayBoundaries(clock, '2026-03-01', 1);
			expect(row.startMs).toBe(Date.UTC(2026, 1, 28, 18, 15));
			expect(hours(row)).toBe(24);
		}
	});

	it('makes_the_Prague_change_days_23_and_25_hours_long', () => {
		const spring = dayBoundaries({ kind: 'civil', zoneId: 'Europe/Prague' }, '2026-03-28', 3);
		expect(spring.map(hours)).toEqual([24, 23, 24]);
		const autumn = dayBoundaries({ kind: 'civil', zoneId: 'Europe/Prague' }, '2026-10-24', 3);
		expect(autumn.map(hours)).toEqual([24, 25, 24]);
		expect(autumn[1].startMs).toBe(Date.UTC(2026, 9, 24, 22, 0));
	});

	it('marks_the_skipped_day_30_December_2011_in_Pacific_Apia_and_keeps_its_neighbours_24_hours', () => {
		const rows = dayBoundaries({ kind: 'civil', zoneId: 'Pacific/Apia' }, '2011-12-29', 4);
		expect(rows.map((r) => r.label)).toEqual(['2011-12-29', '2011-12-30', '2011-12-31', '2012-01-01']);
		expect(rows[1].skipped).toBe(true);
		expect(rows[1].endMs).toBeNull();
		expect(rows[1].startMs).toBe(Date.UTC(2011, 11, 30, 10, 0));
		expect(rows.filter((r) => !r.skipped).map(hours)).toEqual([24, 24, 24]);
		expect(rows[0].endMs).toBe(rows[2].startMs);
	});

	it('starts_a_row_at_the_first_valid_instant_when_local_midnight_is_in_a_gap', () => {
		// Sao Paulo moved 00:00 to 01:00 on 4 November 2018: that day starts at 01:00 (03:00 UTC) and has 23 hours.
		const rows = dayBoundaries({ kind: 'civil', zoneId: 'America/Sao_Paulo' }, '2018-11-03', 2);
		expect(rows[1].startMs).toBe(Date.UTC(2018, 10, 4, 3, 0));
		expect(hours(rows[1])).toBe(23);
		expect(rows[0].endMs).toBe(rows[1].startMs);
	});

	it('starts_a_row_at_the_first_occurrence_when_local_midnight_is_in_a_fold', () => {
		// Havana returns 01:00 to 00:00 on 1 November 2026: local midnight happens twice, the row starts at the first one.
		const r = resolveLocal('America/Havana', 2026, 11, 1, 0, 0);
		expect(r.kind).toBe('fold');
		const [, row] = dayBoundaries({ kind: 'civil', zoneId: 'America/Havana' }, '2026-10-31', 2);
		expect(row.startMs).toBe((r as { firstMs: number }).firstMs);
		expect(hours(row)).toBe(25);
	});

	it('rejects_a_negative_or_fractional_day_count', () => {
		expect(() => dayBoundaries({ kind: 'earth-utc' }, '2026-01-01', -1)).toThrow(RangeError);
		expect(() => dayBoundaries({ kind: 'earth-utc' }, '2026-01-01', 1.5)).toThrow(RangeError);
	});
});
