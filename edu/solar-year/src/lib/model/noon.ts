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
	const maxAltitudeMs = extremum(alt, transitMs - MAX_ALT_WINDOW_MS, transitMs + MAX_ALT_WINDOW_MS, 100, 'max');
	return { transitMs, maxAltitudeMs, maxAltitudeDeg: alt(maxAltitudeMs), equationOfTimeMin: equationOfTimeMin(p, transitMs) };
}
