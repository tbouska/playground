import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { shadow, sunAltAz } from '#lib/model/geometry.ts';
import { createEarthProvider } from '#lib/provider/earth.ts';

interface AltAzCase {
	kind: 'altaz';
	siteId: string;
	latitudeDeg: number;
	longitudeEastDeg: number;
	instantUtcMs: number;
	azimuthDeg: number;
	altitudeDeg: number;
}
const horizons = JSON.parse(readFileSync(new URL('../fixtures/horizons-sun.json', import.meta.url), 'utf8'));
const cases: AltAzCase[] = horizons.cases.filter((c: { kind: string }) => c.kind === 'altaz');
const provider = createEarthProvider();

const GATE_DEG = 0.1;
const wrap180 = (d: number) => ((((d + 180) % 360) + 360) % 360) - 180;
const atPole = (c: AltAzCase) => Math.abs(c.latitudeDeg) === 90;

describe('sunAltAz against Horizons airless apparent altitude and azimuth', () => {
	it('keeps_altitude_within_the_0_10_degree_gate_at_every_observer_and_instant', () => {
		let worst = 0;
		for (const c of cases) {
			const r = sunAltAz(provider, c, c.instantUtcMs);
			const d = Math.abs(r.altitudeDeg - c.altitudeDeg);
			worst = Math.max(worst, d);
			expect(d, `${c.siteId} at ${new Date(c.instantUtcMs).toISOString()}`).toBeLessThan(GATE_DEG);
		}
		console.log(`altitude: worst difference ${worst.toFixed(5)} degrees over ${cases.length} cases`);
	});

	it('keeps_azimuth_within_the_gate_except_at_the_poles_and_within_1_degree_of_the_zenith', () => {
		let worst = 0;
		let compared = 0;
		for (const c of cases) {
			if (atPole(c) || c.altitudeDeg > 89) continue;
			const r = sunAltAz(provider, c, c.instantUtcMs);
			expect(r.azimuthDeg, `${c.siteId} azimuth must exist below the zenith`).not.toBeNull();
			const d = Math.abs(wrap180((r.azimuthDeg as number) - c.azimuthDeg));
			worst = Math.max(worst, d);
			compared++;
			expect(d, `${c.siteId} at ${new Date(c.instantUtcMs).toISOString()}`).toBeLessThan(GATE_DEG);
		}
		console.log(`azimuth: worst difference ${worst.toFixed(5)} degrees over ${compared} cases`);
		expect(compared).toBeGreaterThan(400);
	});

	it('returns_the_pole_altitude_equal_to_declination_whatever_the_pole_meridian', () => {
		const t = Date.UTC(2026, 5, 21, 12);
		const north = sunAltAz(provider, { latitudeDeg: 90, longitudeEastDeg: 0 }, t);
		const turned = sunAltAz(provider, { latitudeDeg: 90, longitudeEastDeg: 0, poleMeridianEastDeg: 90 }, t);
		expect(north.altitudeDeg).toBeCloseTo(north.declinationDeg, 6);
		expect(turned.altitudeDeg).toBeCloseTo(north.altitudeDeg, 9);
		expect(Math.abs(wrap180((turned.azimuthDeg as number) - (north.azimuthDeg as number)))).toBeCloseTo(90, 5);
	});

	it('reports_no_azimuth_when_the_sun_is_at_the_zenith', () => {
		const o = { latitudeDeg: 20, longitudeEastDeg: 15 };
		// A provider with the Sun at declination 20 and an hour angle of zero for this observer: exactly overhead.
		const overhead = {
			...provider,
			sun: () => ({ raHours: 0, decDeg: 20, distanceAu: 1 }),
			gastHours: () => 23
		};
		const r = sunAltAz(overhead, o, Date.UTC(2026, 5, 21, 11));
		expect(r.altitudeDeg).toBeCloseTo(90, 6);
		expect(r.azimuthDeg).toBeNull();
	});
});

describe('shadow', () => {
	it('is_gnomon_height_over_tan_altitude_with_the_bearing_opposite_the_sun', () => {
		const s45 = shadow(45, 90, 2);
		expect(s45.status).toBe('ok');
		if (s45.status === 'ok') {
			expect(s45.lengthM).toBeCloseTo(2, 9);
			expect(s45.bearingDeg).toBe(270);
		}
		const s30 = shadow(30, 200, 1);
		expect(s30.status).toBe('ok');
		if (s30.status === 'ok') {
			expect(s30.lengthM).toBeCloseTo(Math.sqrt(3), 9);
			expect(s30.bearingDeg).toBeCloseTo(20, 9);
		}
	});

	it('says_zenith_when_the_sun_is_overhead_because_the_bearing_has_no_meaning', () => {
		expect(shadow(90, null, 1)).toEqual({ status: 'unavailable', reason: 'zenith' });
	});

	it('says_below_horizon_at_the_horizon_and_down_to_civil_twilight', () => {
		expect(shadow(0, 180, 1)).toEqual({ status: 'unavailable', reason: 'below-horizon' });
		expect(shadow(-3, 180, 1)).toEqual({ status: 'unavailable', reason: 'below-horizon' });
		expect(shadow(-6, 180, 1)).toEqual({ status: 'unavailable', reason: 'below-horizon' });
	});

	it('says_night_below_civil_twilight', () => {
		expect(shadow(-6.01, 180, 1)).toEqual({ status: 'unavailable', reason: 'night' });
		expect(shadow(-40, null, 1)).toEqual({ status: 'unavailable', reason: 'night' });
	});

	it('rejects_a_gnomon_that_is_not_a_positive_number', () => {
		for (const bad of [0, -1, NaN, Infinity]) expect(() => shadow(45, 90, bad)).toThrow(RangeError);
	});

	it('gives_a_shadow_at_the_real_st_lucy_noon_in_pribram', () => {
		const t = Date.UTC(2026, 11, 13, 10, 58);
		const o = { latitudeDeg: 49.69, longitudeEastDeg: 14.01 };
		const { altitudeDeg, azimuthDeg } = sunAltAz(provider, o, t);
		const s = shadow(altitudeDeg, azimuthDeg, 1);
		expect(s.status).toBe('ok');
		if (s.status === 'ok') {
			expect(s.lengthM).toBeCloseTo(1 / Math.tan((17.15 * Math.PI) / 180), 1);
			expect(s.bearingDeg).toBeGreaterThan(355);
		}
	});
});
