import { offsetMinutes, standardOffsetMinutes, type Clock } from '#lib/clock/civil.ts';
import { coverageStatus } from '#lib/model/coverage.ts';
import { extremum, findRoot } from '#lib/model/events.ts';
import { sunAltAz, type ObserverPoint } from '#lib/model/geometry.ts';
import type { SunProvider } from '#lib/provider/earth.ts';

const MS_PER_HOUR = 3_600_000;
const MS_PER_DAY = 86_400_000;
const wrap12 = (h: number) => ((((h + 12) % 24) + 24) % 24) - 12;
// A true transit has hour angle 0; the root finder also returns the +-12 h wrap jump, which this tolerance rejects.
const TRANSIT_RESIDUAL_HOURS = 0.01;
const MAX_ALT_WINDOW_MS = 2 * MS_PER_HOUR;

/**
 * Equation of time in minutes: apparent solar time minus mean solar time, positive when the Sun is ahead.
 * Apparent solar time at longitude 0 = GAST - RA + 12 h; mean solar time = UT, taken as UTC (the provider's
 * stated approximation, at most 0.9 s). Both sides carry the observer's longitude, which cancels.
 */
export function equationOfTimeMin(p: SunProvider, tMs: number): number {
	const utHours = (((tMs % MS_PER_DAY) + MS_PER_DAY) % MS_PER_DAY) / MS_PER_HOUR;
	return wrap12(p.gastHours(tMs) - p.sun(tMs).raHours + 12 - utHours) * 60;
}

export interface SolarNoon {
	/** Upper transit in the 24 h from dayStartMs, or null when none falls inside (a solar day is 24 h plus or minus 30 s). */
	transitMs: number | null;
	/** Highest altitude near that transit. It differs from the transit when the declination changes fast. */
	maxAltitudeMs: number | null;
	maxAltitudeDeg: number | null;
	/** At the transit, or at the middle of the window when there is none. */
	equationOfTimeMin: number;
}

/** Upper transit (hour angle 0, found as a root) and maximum altitude (found as an extremum), reported separately (REQ-006.2). */
export function solarNoon(p: SunProvider, o: ObserverPoint, dayStartMs: number): SolarNoon {
	const hourAngle = (t: number) => sunAltAz(p, o, t).hourAngleHours;
	const roots = findRoot(hourAngle, dayStartMs, dayStartMs + MS_PER_DAY, 600_000, 100).filter(
		(t) => Math.abs(hourAngle(t)) < TRANSIT_RESIDUAL_HOURS
	);
	const transitMs = roots[0] ?? null;
	if (transitMs === null) {
		return { transitMs, maxAltitudeMs: null, maxAltitudeDeg: null, equationOfTimeMin: equationOfTimeMin(p, dayStartMs + MS_PER_DAY / 2) };
	}
	const alt = (t: number) => sunAltAz(p, o, t).altitudeDeg;
	const found = extremum(alt, transitMs - MAX_ALT_WINDOW_MS, transitMs + MAX_ALT_WINDOW_MS, 100, 'max');
	// At and near the poles the altitude only climbs or falls here: the edge of the window is not a highest Sun.
	if (MAX_ALT_WINDOW_MS - Math.abs(found - transitMs) < 1000) {
		return { transitMs, maxAltitudeMs: null, maxAltitudeDeg: null, equationOfTimeMin: equationOfTimeMin(p, transitMs) };
	}
	const maxAltitudeMs = found;
	return { transitMs, maxAltitudeMs, maxAltitudeDeg: alt(maxAltitudeMs), equationOfTimeMin: equationOfTimeMin(p, transitMs) };
}

/** The upper transit in [startMs, endMs), a calendar day of 23 to 25 hours; null when there is none or it has no meaning. */
export function noonWithin(p: SunProvider, o: ObserverPoint, startMs: number, endMs: number): (SolarNoon & { transitMs: number }) | null {
	if (Math.abs(o.latitudeDeg) === 90 && o.poleMeridianEastDeg === undefined) return null;
	// solarNoon looks 24 hours ahead: look from both ends of the day.
	for (const from of [startMs, endMs - MS_PER_DAY]) {
		const noon = solarNoon(p, o, from);
		const t = noon.transitMs;
		if (t !== null && t >= startMs && t < endMs) return { ...noon, transitMs: t };
	}
	return null;
}

export interface NoonPoint {
	dateIso: string;
	/** Clock reading of the upper transit in minutes after midnight, [0, 1440). */
	clockMinutes: number | null;
}

/** The clock with daylight saving taken away: the zone's standard offset of that year. Other clocks have none to take. */
export const standardClock = (clock: Clock, year: number): Clock =>
	clock.kind === 'civil' ? { kind: 'fixed-offset', offsetMinutes: standardOffsetMinutes(clock.zoneId, year) } : clock;

/**
 * Solar noon on a clock for every date of a year (REQ-006.6). The date is the local solar date. The transit solves
 * hour angle = 0, that is UT = 12 h - longitude - E(UT), by iteration: far cheaper than a root search a day.
 */
export function annualNoonCurve(p: SunProvider, o: ObserverPoint, clock: Clock, year: number): NoonPoint[] {
	const pole = Math.abs(o.latitudeDeg) === 90;
	const longitude = pole ? o.poleMeridianEastDeg : o.longitudeEastDeg;
	const days = (Date.UTC(year + 1, 0, 1) - Date.UTC(year, 0, 1)) / MS_PER_DAY;
	return Array.from({ length: days }, (_, i) => {
		const day = Date.UTC(year, 0, 1 + i);
		const dateIso = new Date(day).toISOString().slice(0, 10);
		if (longitude === undefined) return { dateIso, clockMinutes: null };
		const mean = day + 12 * MS_PER_HOUR - longitude * 240_000;
		let t = mean;
		for (let k = 0; k < 3; k++) t = mean - equationOfTimeMin(p, t) * 60_000;
		if (coverageStatus(t, p.coverage).status !== 'ok') return { dateIso, clockMinutes: null };
		// By definition the apparent solar clock reads noon at the transit.
		if (clock.kind === 'apparent-solar') return { dateIso, clockMinutes: 720 };
		const offset =
			clock.kind === 'civil' ? offsetMinutes(clock.zoneId, t)
			: clock.kind === 'fixed-offset' ? clock.offsetMinutes
			: clock.kind === 'local-mean-solar' ? longitude * 4
			: 0;
		const minutes = (t - day) / 60_000 + offset;
		return { dateIso, clockMinutes: ((minutes % 1440) + 1440) % 1440 };
	});
}
