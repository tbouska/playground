import type { SunProvider } from '#lib/provider/earth.ts';

/** A place on the surface. At exactly +-90 degrees latitude azimuth needs a reference meridian, `poleMeridianEastDeg`. */
export interface ObserverPoint {
	latitudeDeg: number;
	longitudeEastDeg: number;
	poleMeridianEastDeg?: number;
}

export interface AltAz {
	altitudeDeg: number;
	/** Clockwise from north; null at the zenith and nadir, where it has no meaning. */
	azimuthDeg: number | null;
	hourAngleHours: number;
	declinationDeg: number;
}

const RAD = Math.PI / 180;
const DEG = 180 / Math.PI;
const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
const wrap12 = (h: number) => ((((h + 12) % 24) + 24) % 24) - 12;
// Horizontal component below this is "at the zenith": cos(altitude) < 1e-6 is within 0.2 arcseconds.
const ZENITH_EPS = 1e-6;

/**
 * Geocentric apparent Sun as seen from a surface point, no refraction. Angles are degrees at the edge, radians inside.
 * altitude = asin(sin(lat) sin(dec) + cos(lat) cos(dec) cos(H)); azimuth = atan2(east, north) clockwise from north.
 */
export function sunAltAz(p: SunProvider, o: ObserverPoint, tMs: number): AltAz {
	const sun = p.sun(tMs);
	// At a pole every meridian meets, so the stated pole meridian orients the hour angle and with it the azimuth.
	const longitudeDeg =
		Math.abs(o.latitudeDeg) === 90 && o.poleMeridianEastDeg !== undefined ? o.poleMeridianEastDeg : o.longitudeEastDeg;
	const hourAngleHours = wrap12(p.gastHours(tMs) + longitudeDeg / 15 - sun.raHours);
	const phi = o.latitudeDeg * RAD;
	const delta = sun.decDeg * RAD;
	const h = hourAngleHours * 15 * RAD;

	const sinAlt = Math.sin(phi) * Math.sin(delta) + Math.cos(phi) * Math.cos(delta) * Math.cos(h);
	const altitudeDeg = Math.asin(clamp(sinAlt, -1, 1)) * DEG;

	const north = Math.sin(delta) * Math.cos(phi) - Math.cos(delta) * Math.sin(phi) * Math.cos(h);
	const east = -Math.cos(delta) * Math.sin(h);
	const azimuthDeg = Math.hypot(north, east) < ZENITH_EPS ? null : (((Math.atan2(east, north) * DEG) % 360) + 360) % 360;

	return { altitudeDeg, azimuthDeg, hourAngleHours, declinationDeg: sun.decDeg };
}

export type ShadowResult =
	| { status: 'ok'; lengthM: number; bearingDeg: number }
	| { status: 'unavailable'; reason: 'zenith' | 'below-horizon' | 'night' };

/** Below this altitude (civil twilight limit) the Sun is gone and there is no shadow to speak of. */
const NIGHT_BELOW_DEG = -6;

/**
 * Shadow of a vertical gnomon on level ground: length = height / tan(altitude), bearing opposite the Sun (REQ-006.3).
 * Zenith (bearing undefined), at or below the horizon, and night are explicit unavailable states (REQ-006.4).
 * Slope, clouds and terrain are outside the model (REQ-006.5).
 */
export function shadow(altitudeDeg: number, azimuthDeg: number | null, gnomonM: number): ShadowResult {
	if (!Number.isFinite(gnomonM) || gnomonM <= 0) throw new RangeError(`gnomon height must be a positive number, got ${gnomonM}`);
	if (altitudeDeg < NIGHT_BELOW_DEG) return { status: 'unavailable', reason: 'night' };
	if (altitudeDeg <= 0) return { status: 'unavailable', reason: 'below-horizon' };
	if (azimuthDeg === null) return { status: 'unavailable', reason: 'zenith' };
	return {
		status: 'ok',
		lengthM: gnomonM / Math.tan(altitudeDeg * RAD),
		bearingDeg: (azimuthDeg + 180) % 360
	};
}
