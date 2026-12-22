import * as Astronomy from 'astronomy-engine';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { coverageStatus, EARTH_COVERAGE } from '#lib/model/coverage.ts';
import { createEarthProvider, EARTH_PROVIDER_ID } from '#lib/provider/earth.ts';
import { DATA_VERSION, MODEL_VERSION } from '#lib/version.ts';
import { validateFixture } from '../fixtures/schema';

interface RadecCase { kind: 'radec'; instantUtcMs: number; raDeg: number; decDeg: number }
const horizons = JSON.parse(readFileSync(new URL('../fixtures/horizons-sun.json', import.meta.url), 'utf8'));
const radec: RadecCase[] = horizons.cases.filter((c: { kind: string }) => c.kind === 'radec');
const provider = createEarthProvider();

const wrap180 = (d: number) => ((((d + 180) % 360) + 360) % 360) - 180;
const GATE_DEG = 0.1;

/** Angular distance on the sky, in degrees, between two RA/Dec pairs given in degrees. */
function separation(ra1: number, dec1: number, ra2: number, dec2: number): number {
	const dRa = wrap180(ra1 - ra2) * Math.cos((((dec1 + dec2) / 2) * Math.PI) / 180);
	return Math.hypot(dRa, dec1 - dec2);
}

describe('earth provider', () => {
	it('uses_a_fixture_set_that_is_well_formed', () => {
		expect(validateFixture(horizons)).toEqual([]);
		expect(radec.length).toBeGreaterThanOrEqual(40);
	});

	it('matches_horizons_apparent_ra_dec_of_date_within_the_0_10_degree_gate', () => {
		let worst = 0;
		for (const c of radec) {
			const s = provider.sun(c.instantUtcMs);
			worst = Math.max(worst, separation(s.raHours * 15, s.decDeg, c.raDeg, c.decDeg));
		}
		console.log(`provider vs Horizons apparent of date: worst separation ${worst.toFixed(5)} degrees over ${radec.length} instants`);
		expect(worst).toBeLessThan(GATE_DEG);
	});

	it('needs_the_rotation_to_of_date_because_the_raw_j2000_vector_breaks_the_gate', () => {
		const late = radec.filter((c) => new Date(c.instantUtcMs).getUTCFullYear() >= 2040);
		expect(late.length).toBeGreaterThan(0);
		for (const c of late) {
			const t = Astronomy.MakeTime(new Date(c.instantUtcMs));
			const eqj = Astronomy.EquatorFromVector(Astronomy.GeoVector(Astronomy.Body.Sun, t, true));
			expect(separation(eqj.ra * 15, eqj.dec, c.raDeg, c.decDeg)).toBeGreaterThan(GATE_DEG);
		}
	});

	it('reports_distance_near_one_au_and_longitude_and_sidereal_time_in_range', () => {
		const t = Date.UTC(2026, 11, 13, 10, 58);
		const d = provider.sun(t).distanceAu;
		expect(d).toBeGreaterThan(0.98);
		expect(d).toBeLessThan(1.02);
		const lon = provider.eclipticLongitudeDeg(t);
		expect(lon).toBeGreaterThanOrEqual(0);
		expect(lon).toBeLessThan(360);
		expect(lon).toBeCloseTo(261.5, 0);
		const gast = provider.gastHours(t);
		expect(gast).toBeGreaterThanOrEqual(0);
		expect(gast).toBeLessThan(24);
	});

	it('names_the_installed_library_version', () => {
		const pkg = JSON.parse(readFileSync(new URL('../../node_modules/astronomy-engine/package.json', import.meta.url), 'utf8'));
		expect(EARTH_PROVIDER_ID).toBe(`astronomy-engine@${pkg.version}`);
		expect(provider.id).toBe(EARTH_PROVIDER_ID);
	});
});

describe('coverage', () => {
	it('answers_unavailable_out_of_coverage_before_2000_and_from_2051', () => {
		expect(coverageStatus(Date.UTC(1999, 11, 31, 23, 59, 59))).toEqual({ status: 'unavailable', reason: 'out-of-coverage' });
		expect(coverageStatus(Date.UTC(2051, 0, 1))).toEqual({ status: 'unavailable', reason: 'out-of-coverage' });
		expect(coverageStatus(NaN)).toEqual({ status: 'unavailable', reason: 'out-of-coverage' });
	});

	it('accepts_the_first_and_last_millisecond_of_the_profile', () => {
		expect(coverageStatus(Date.UTC(2000, 0, 1))).toEqual({ status: 'ok' });
		expect(coverageStatus(Date.UTC(2051, 0, 1) - 1)).toEqual({ status: 'ok' });
		expect(provider.coverage).toEqual(EARTH_COVERAGE);
	});

	it('covers_every_fixture_instant', () => {
		for (const c of radec) expect(coverageStatus(c.instantUtcMs)).toEqual({ status: 'ok' });
	});
});

describe('generated versions', () => {
	it('carry_a_package_version_and_a_data_hash', () => {
		expect(MODEL_VERSION).toMatch(/^\d+\.\d+\.\d+\+\S+$/);
		expect(DATA_VERSION).toMatch(/^[0-9a-f]{12}$/);
	});
});
