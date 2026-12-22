import * as Astronomy from 'astronomy-engine';
import { EARTH_COVERAGE } from '#lib/model/coverage.ts';

/**
 * Where the Sun is, and what the sky clock reads. Everything the model computes comes through
 * this interface, so another provider (a teaching Earth, a later body) can replace it (REQ-002).
 */
export interface SunProvider {
	readonly id: string;
	readonly coverage: { fromMs: number; toMs: number };
	/** Geocentric apparent right ascension and declination of date, and distance. */
	sun(tMs: number): { raHours: number; decDeg: number; distanceAu: number };
	/** Apparent solar longitude of date, [0, 360). */
	eclipticLongitudeDeg(tMs: number): number;
	/** Greenwich apparent sidereal time, [0, 24). */
	gastHours(tMs: number): number;
}

// The library takes a bare number as J2000 days, never as epoch milliseconds, so every call passes a Date.
const at = (tMs: number) => Astronomy.MakeTime(new Date(tMs));

export const EARTH_PROVIDER_ID = 'astronomy-engine@2.1.19';

/**
 * Sun position from astronomy-engine. GeoVector is J2000 (EQJ), so it is rotated to the true
 * equator of date (precession and nutation) before RA and Dec are read. Aberration is on.
 * No Observer is passed, so there is no topocentric parallax (at most 0.0024 degrees for the Sun).
 */
export function createEarthProvider(): SunProvider {
	return {
		id: EARTH_PROVIDER_ID,
		coverage: EARTH_COVERAGE,
		sun(tMs) {
			const t = at(tMs);
			const j2000 = Astronomy.GeoVector(Astronomy.Body.Sun, t, true);
			const ofDate = Astronomy.RotateVector(Astronomy.Rotation_EQJ_EQD(t), j2000);
			const eq = Astronomy.EquatorFromVector(ofDate);
			return { raHours: eq.ra, decDeg: eq.dec, distanceAu: eq.dist };
		},
		eclipticLongitudeDeg: (tMs) => Astronomy.SunPosition(at(tMs)).elon,
		gastHours: (tMs) => Astronomy.SiderealTime(at(tMs))
	};
}
