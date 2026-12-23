import { describe, expect, test } from 'vitest';
import type { RowClock } from '#lib/clock/civil.ts';
import { dayOf, noonOn, resolveWall, shiftDays, wallAt } from '#lib/scenario/selection.ts';

const prague: RowClock = { kind: 'civil', zoneId: 'Europe/Prague' };

describe('selection', () => {
	test('wall_time_round_trips_on_civil_and_fixed_clocks', () => {
		for (const clock of [prague, { kind: 'fixed-offset', offsetMinutes: 345 }, { kind: 'earth-utc' }] as RowClock[]) {
			const r = resolveWall(clock, '2026-12-13', '11:58');
			expect(r.kind).toBe('ok');
			if (r.kind === 'ok') expect(wallAt(clock, r.instantMs)).toEqual({ date: '2026-12-13', time: '11:58' });
		}
	});

	test('next_day_keeps_the_wall_time_across_a_clock_change', () => {
		const before = Date.UTC(2026, 2, 28, 11, 0); // 12:00 CET
		expect(wallAt(prague, shiftDays(prague, before, 1))).toEqual({ date: '2026-03-29', time: '12:00' });
	});

	test('noon_falls_on_the_asked_day_also_on_a_25_hour_day', () => {
		const t = noonOn({ kind: 'preset', siteId: 'pribram' }, prague, '2026-10-25');
		const { startMs, endMs } = dayOf(prague, '2026-10-25');
		expect(endMs - startMs).toBe(25 * 3_600_000);
		expect(t).not.toBeNull();
		expect(wallAt(prague, t!).time.startsWith('11:4')).toBe(true);
	});

	test('previous_day_passes_over_a_skipped_calendar_day', () => {
		const apia: RowClock = { kind: 'civil', zoneId: 'Pacific/Apia' };
		const r = resolveWall(apia, '2011-12-31', '12:00');
		if (r.kind !== 'ok') throw new Error(r.kind);
		expect(wallAt(apia, shiftDays(apia, r.instantMs, -1)).date).toBe('2011-12-29');
	});

	test('times_round_to_the_nearest_minute_and_never_leave_their_day', () => {
		const utc: RowClock = { kind: 'earth-utc' };
		expect(wallAt(utc, Date.UTC(2026, 11, 13, 11, 58, 30))).toEqual({ date: '2026-12-13', time: '11:59' });
		expect(wallAt(utc, Date.UTC(2026, 11, 13, 23, 59, 45))).toEqual({ date: '2026-12-13', time: '23:59' });
	});

	test('unknown_place_has_no_noon', () => {
		expect(noonOn({ kind: 'preset', siteId: 'atlantis' }, prague, '2026-12-13')).toBeNull();
	});
});
