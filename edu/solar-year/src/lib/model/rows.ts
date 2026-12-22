import { dayBoundaries, offsetMinutes, type RowClock } from '#lib/clock/civil.ts';
import { coverageStatus } from '#lib/model/coverage.ts';
import { solveEvents, THRESHOLDS, type SolarEvent, type ThresholdId } from '#lib/model/events.ts';
import { sunAltAz, type ObserverPoint } from '#lib/model/geometry.ts';
import { solarNoon } from '#lib/model/noon.ts';
import type { SunProvider } from '#lib/provider/earth.ts';

export type Band = 'daylight' | 'civil' | 'nautical' | 'astronomical' | 'night';
export interface RowInterval {
	band: Band;
	startMs: number;
	endMs: number;
}
export type RowStatus =
	| 'ok'
	| 'continuous-light'
	| 'continuous-dark'
	| 'touch'
	| 'transition-outside-row'
	| 'polar-meridian-ambiguous'
	| 'unavailable'
	| 'skipped-date'
	| 'out-of-coverage';

export interface DayRow {
	label: string; // YYYY-MM-DD on the row clock
	startMs: number;
	endMs: number; // exclusive; equal to startMs for a skipped date
	elapsedS: number;
	/** Contiguous bands from startMs to endMs. The first band is classified from the altitude at startMs (carry-in). */
	intervals: RowInterval[];
	eventIds: string[];
	events: SolarEvent[];
	daylightS: number;
	/** Signed change from the previous row; null when there is no comparable previous row. */
	deltaDaylightS: number | null;
	status: RowStatus;
	/** Why the status is not `ok`, in plain words for the developer; the interface maps `status` to learner text. */
	reason?: string;
	/** True when no interval of the row is below -18 degrees, even if the Sun sets (REQ-004.3). Absent on rows without intervals. */
	noAstronomicalDarkness?: true;
	/** UTC offsets in force during the row, in order (two on a day with a clock change). */
	utcOffsetsMin: number[];
}

// Bands from the darkest up; a crossing of the threshold at index i separates BANDS[i - 1] from BANDS[i] (index 0 is night).
const BANDS: Band[] = ['night', 'astronomical', 'nautical', 'civil', 'daylight'];
const LEVEL: Partial<Record<ThresholdId, number>> = { astronomical: 1, nautical: 2, civil: 3, 'rise-set': 4 };
const ROW_THRESHOLDS: ThresholdId[] = ['rise-set', 'civil', 'nautical', 'astronomical'];

export function bandOf(altitudeDeg: number): Band {
	if (altitudeDeg > THRESHOLDS['rise-set']) return 'daylight';
	if (altitudeDeg > THRESHOLDS.civil) return 'civil';
	if (altitudeDeg > THRESHOLDS.nautical) return 'nautical';
	if (altitudeDeg > THRESHOLDS.astronomical) return 'astronomical';
	return 'night';
}

const emptyRow = (label: string, startMs: number, endMs: number, status: RowStatus, reason: string, utcOffsetsMin: number[]): DayRow => ({
	label, startMs, endMs, elapsedS: (endMs - startMs) / 1000, intervals: [], eventIds: [], events: [], daylightS: 0, deltaDaylightS: null, status, reason, utcOffsetsMin
});

function offsetsOf(clock: RowClock, startMs: number, endMs: number): number[] {
	if (clock.kind === 'earth-utc') return [0];
	if (clock.kind === 'fixed-offset') return [clock.offsetMinutes];
	return [...new Set([offsetMinutes(clock.zoneId, startMs), offsetMinutes(clock.zoneId, Math.max(startMs, endMs - 1))])];
}

/** The upper transit that falls in [startMs, endMs): the row may be 23 or 25 hours, while solarNoon looks 24 hours ahead. */
function transitIn(p: SunProvider, o: ObserverPoint, startMs: number, endMs: number): number | null {
	for (const from of [startMs, endMs - 86_400_000]) {
		const t = solarNoon(p, o, from).transitMs;
		if (t !== null && t >= startMs && t < endMs) return t;
	}
	return null;
}

/**
 * Why a row has, or lacks, a sunrise and a sunset. Rise and set are the crossings of the rise-set threshold; a touch is never
 * counted as one (REQ-004.2). A row with a crossing of one kind only has the other in a neighbouring row.
 */
function classify(intervals: RowInterval[], events: SolarEvent[]): { status: RowStatus; reason?: string } {
	const atHorizon = events.filter((e) => e.threshold === 'rise-set');
	const rises = atHorizon.filter((e) => e.category === 'crossing' && e.direction === 'ascending').length;
	const sets = atHorizon.filter((e) => e.category === 'crossing' && e.direction === 'descending').length;
	const touches = atHorizon.filter((e) => e.category === 'touch').length;
	if (rises > 0 && sets > 0) return { status: 'ok' };
	if (rises + sets === 0) {
		if (touches > 0) return { status: 'touch', reason: 'the Sun touches the rise and set altitude without crossing it: no sunrise or sunset' };
		return intervals.every((i) => i.band === 'daylight')
			? { status: 'continuous-light', reason: 'the Sun stays above the rise and set altitude all row' }
			: { status: 'continuous-dark', reason: 'the Sun stays below the rise and set altitude all row' };
	}
	return {
		status: 'transition-outside-row',
		reason: rises === 0 ? 'the sunrise of this light period is in a neighbouring row' : 'the sunset of this light period is in a neighbouring row'
	};
}

const isExactPole = (o: ObserverPoint) => Math.abs(o.latitudeDeg) === 90;

function buildRow(p: SunProvider, o: ObserverPoint, label: string, startMs: number, endMs: number, utcOffsetsMin: number[]): DayRow {
	const alt = (t: number) => sunAltAz(p, o, t).altitudeDeg;
	const { events: crossings } = solveEvents(alt, startMs, endMs, ROW_THRESHOLDS);

	const intervals: RowInterval[] = [];
	let band = bandOf(alt(startMs));
	let from = startMs;
	for (const e of crossings) {
		if (e.category !== 'crossing' || !e.threshold) continue;
		const level = LEVEL[e.threshold] as number;
		if (e.instantUtcMs > from) intervals.push({ band, startMs: from, endMs: e.instantUtcMs });
		band = BANDS[e.direction === 'ascending' ? level : level - 1];
		from = e.instantUtcMs;
	}
	intervals.push({ band, startMs: from, endMs });

	// At an exact pole every meridian meets: with no stated reference meridian a transit has no meaning, so none is invented.
	const poleAmbiguous = isExactPole(o) && o.poleMeridianEastDeg === undefined;
	const transit = poleAmbiguous ? null : transitIn(p, o, startMs, endMs);
	const events: SolarEvent[] = [...crossings];
	if (transit !== null) {
		events.push({ id: `upper-transit:${Math.round(transit)}`, category: 'upper-transit', instantUtcMs: transit, direction: 'stationary', order: 0, quality: 'ok' });
	}
	events.sort((a, b) => a.instantUtcMs - b.instantUtcMs);
	const ordered = events.map((e, order) => ({ ...e, order }));

	const daylightS = intervals.filter((i) => i.band === 'daylight').reduce((sum, i) => sum + (i.endMs - i.startMs) / 1000, 0);
	const light = classify(intervals, ordered);
	const verdict = poleAmbiguous
		? {
				status: 'polar-meridian-ambiguous' as const,
				reason: `at an exact pole transit and azimuth need a stated reference meridian; light state: ${light.status}${light.reason ? ` (${light.reason})` : ''}`
			}
		: light;
	return {
		label, startMs, endMs, elapsedS: (endMs - startMs) / 1000, intervals,
		eventIds: ordered.map((e) => e.id), events: ordered, daylightS, deltaDaylightS: null, ...verdict,
		...(intervals.every((i) => i.band !== 'night') ? { noAstronomicalDarkness: true as const } : {}),
		utcOffsetsMin
	};
}

/**
 * One row per calendar day of the row clock, from `fromDate` for `days` days. A day with a clock change is 23 or 25 hours and
 * its elapsed time says so. Daylight is the summed length of the daylight intervals inside the row, so an interval that
 * crosses the row boundary counts in both rows, each for its own part. endMs is exclusive.
 */
export function buildRows(p: SunProvider, o: ObserverPoint, clock: RowClock, fromDate: string, days: number): DayRow[] {
	const validObserver =
		Number.isFinite(o.latitudeDeg) && Math.abs(o.latitudeDeg) <= 90 && Number.isFinite(o.longitudeEastDeg) &&
		(o.poleMeridianEastDeg === undefined || Number.isFinite(o.poleMeridianEastDeg));
	const rows: DayRow[] = dayBoundaries(clock, fromDate, days).map((b) => {
		if (b.endMs === null) return emptyRow(b.label, b.startMs, b.startMs, 'skipped-date', 'the clock skipped this calendar day', offsetsOf(clock, b.startMs, b.startMs));
		const utcOffsetsMin = offsetsOf(clock, b.startMs, b.endMs);
		if (coverageStatus(b.startMs, p.coverage).status !== 'ok' || coverageStatus(b.endMs - 1, p.coverage).status !== 'ok') {
			return emptyRow(b.label, b.startMs, b.endMs, 'out-of-coverage', 'outside the time span this profile covers', utcOffsetsMin);
		}
		if (!validObserver) return emptyRow(b.label, b.startMs, b.endMs, 'unavailable', 'the observer latitude or longitude is not a valid number', utcOffsetsMin);
		try {
			return buildRow(p, o, b.label, b.startMs, b.endMs, utcOffsetsMin);
		} catch (err) {
			// A failed computation is reported on its row, with the cause, instead of a blank or a guess (REQ-004.1).
			return emptyRow(b.label, b.startMs, b.endMs, 'unavailable', `computation failed: ${err instanceof Error ? err.message : String(err)}`, utcOffsetsMin);
		}
	});
	return withDeltas(rows);
}

/** Sets each row's signed daylight change from the row before it, or null when either row has no intervals. Returns copies. */
export function withDeltas(rows: DayRow[]): DayRow[] {
	return rows.map((row, i) => {
		const prev = rows[i - 1];
		const comparable = prev && prev.intervals.length > 0 && row.intervals.length > 0;
		return { ...row, deltaDaylightS: comparable ? row.daylightS - prev.daylightS : null };
	});
}
