import { readFileSync } from 'node:fs';
import * as Astronomy from 'astronomy-engine';
import { describe, expect, it } from 'vitest';
import { seasonInstants, type SeasonInstants } from '#lib/model/seasons.ts';
import { createEarthProvider } from '#lib/provider/earth.ts';

const cases: { kind: string; year: number; event: string; instantUtcMs: number }[] = JSON.parse(
	readFileSync(new URL('../fixtures/usno-eot-seasons.json', import.meta.url), 'utf8')
).cases.filter((c: { kind: string }) => c.kind === 'season');
const provider = createEarthProvider();
const MS_PER_MIN = 60_000;
const GATE_MS = 5 * MS_PER_MIN;

const KEY: Record<string, keyof SeasonInstants> = {
	'march-equinox': 'marchEquinoxMs',
	'june-solstice': 'juneSolsticeMs',
	'september-equinox': 'septemberEquinoxMs',
	'december-solstice': 'decemberSolsticeMs'
};
const library = (year: number): SeasonInstants => {
	const s = Astronomy.Seasons(year);
	return {
		marchEquinoxMs: s.mar_equinox.date.getTime(),
		juneSolsticeMs: s.jun_solstice.date.getTime(),
		septemberEquinoxMs: s.sep_equinox.date.getTime(),
		decemberSolsticeMs: s.dec_solstice.date.getTime()
	};
};

describe('seasonInstants for every year 2000 to 2050', () => {
	it('agrees_within_5_minutes_with_the_USNO_table', () => {
		expect(cases).toHaveLength(204);
		let worst = 0;
		for (const c of cases) {
			const got = seasonInstants(provider, c.year)[KEY[c.event]];
			const d = Math.abs(got - c.instantUtcMs);
			worst = Math.max(worst, d);
			expect(d, `${c.year} ${c.event}`).toBeLessThanOrEqual(GATE_MS);
		}
		console.log(`seasons vs USNO: ${cases.length} cases, worst difference ${(worst / 1000).toFixed(1)} s`);
	});

	it('agrees_within_5_minutes_with_Seasons_of_astronomy_engine', () => {
		let worst = 0;
		for (let year = 2000; year <= 2050; year++) {
			const got = seasonInstants(provider, year);
			const ref = library(year);
			for (const k of Object.keys(ref) as (keyof SeasonInstants)[]) {
				const d = Math.abs(got[k] - ref[k]);
				worst = Math.max(worst, d);
				expect(d, `${year} ${k}`).toBeLessThanOrEqual(GATE_MS);
			}
		}
		console.log(`seasons vs astronomy-engine Seasons(): worst difference ${(worst / 1000).toFixed(1)} s`);
	});

	it('orders_the_four_instants_inside_the_year', () => {
		for (let year = 2000; year <= 2050; year++) {
			const s = seasonInstants(provider, year);
			expect(Date.UTC(year, 0, 1)).toBeLessThan(s.marchEquinoxMs);
			expect(s.marchEquinoxMs).toBeLessThan(s.juneSolsticeMs);
			expect(s.juneSolsticeMs).toBeLessThan(s.septemberEquinoxMs);
			expect(s.septemberEquinoxMs).toBeLessThan(s.decemberSolsticeMs);
			expect(s.decemberSolsticeMs).toBeLessThan(Date.UTC(year + 1, 0, 1));
		}
	});
});
