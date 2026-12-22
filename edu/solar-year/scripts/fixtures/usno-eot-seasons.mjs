// Generates tests/fixtures/usno-eot-seasons.json (seasons from USNO, equation of time from JPL Horizons)
// and tests/fixtures/synthetic-roots.json (analytic functions with exact roots, no network).
// Needs network for the first file, runs by hand, never in `npm test`. It sends public years and instants only.
// Run from edu/solar-year: node scripts/fixtures/usno-eot-seasons.mjs
import { writeFileSync } from 'node:fs';
import { checksumOf } from '../../tests/fixtures/checksum.mjs';

const USNO = 'https://aa.usno.navy.mil/api/seasons';
const HORIZONS = 'https://ssd.jpl.nasa.gov/api/horizons.api';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function getJson(url) {
	for (let attempt = 1; attempt <= 4; attempt++) {
		try {
			const res = await fetch(url, { signal: AbortSignal.timeout(60_000) });
			if (!res.ok) throw new Error(`HTTP ${res.status}`);
			return await res.json();
		} catch (err) {
			if (attempt === 4) throw new Error(`${url}: ${err.message}`);
			await sleep(2000 * attempt);
		}
	}
}

// ---- seasons: every year 2000-2050, four events, minute resolution, UTC ----
const SEASON_NAMES = ['march-equinox', 'june-solstice', 'september-equinox', 'december-solstice'];
const seasonCases = [];
let usnoVersion = '';
for (let year = 2000; year <= 2050; year++) {
	const body = await getJson(`${USNO}?year=${year}&tz=0&dst=false`);
	usnoVersion = body.apiversion;
	const four = body.data.filter((d) => d.phenom === 'Equinox' || d.phenom === 'Solstice');
	if (four.length !== 4) throw new Error(`year ${year}: expected 4 season events, got ${four.length}`);
	four.forEach((d, i) => {
		const [hh, mm] = d.time.split(':').map(Number);
		seasonCases.push({
			kind: 'season', year, event: SEASON_NAMES[i], reference: { phenom: d.phenom, month: d.month, day: d.day, time: d.time },
			instantUtcMs: Date.UTC(d.year, d.month - 1, d.day, hh, mm)
		});
	});
	await sleep(250);
}

// ---- equation of time: Horizons local apparent solar time at longitude 0, E = apparent - mean (UT) ----
const YEARS = [2000, 2013, 2026, 2038, 2049];
const EOT_INSTANTS = YEARS.flatMap((y) =>
	Array.from({ length: 24 }, (_, i) => Date.UTC(y, Math.floor(i / 2), i % 2 === 0 ? 3 : 18, 12))
);
const MONTHS = { Jan: 0, Feb: 1, Mar: 2, Apr: 3, May: 4, Jun: 5, Jul: 6, Aug: 7, Sep: 8, Oct: 9, Nov: 10, Dec: 11 };
function parseTime(text) {
	const m = /^\s*(\d{4})-([A-Za-z]{3})-(\d{2}) (\d{2}):(\d{2}):(\d{2})\.(\d{3})/.exec(text);
	if (!m) throw new Error(`unreadable time "${text}"`);
	return Date.UTC(+m[1], MONTHS[m[2]], +m[3], +m[4], +m[5], +m[6], +m[7]);
}
const wrap12 = (h) => ((((h + 12) % 24) + 24) % 24) - 12;

// One request per year keeps the URL short; the instants fall at 12:00 UT, so each JD ends in .0 and prints as an integer.
let hzVersion = 'unknown';
const rows = [];
for (const y of YEARS) {
	const chunk = EOT_INSTANTS.filter((ms) => new Date(ms).getUTCFullYear() === y);
	const hz = new URL(HORIZONS);
	Object.entries({
		format: 'json', COMMAND: "'10'", OBJ_DATA: "'NO'", MAKE_EPHEM: "'YES'", EPHEM_TYPE: "'OBSERVER'",
		CENTER: "'coord@399'", COORD_TYPE: "'GEODETIC'", SITE_COORD: "'0,0,0'", TLIST_TYPE: "'JD'",
		TLIST: `'${chunk.map((ms) => String(ms / 86_400_000 + 2_440_587.5)).join(' ')}'`, TIME_TYPE: "'UT'", QUANTITIES: "'34'", CSV_FORMAT: "'YES'", TIME_DIGITS: "'FRACSEC'"
	}).forEach(([k, v]) => hz.searchParams.set(k, v));
	const hzBody = await getJson(hz);
	hzVersion = hzBody.signature?.version ?? hzVersion;
	const part = hzBody.result.split('$$SOE')[1]?.split('$$EOE')[0]?.trim().split('\n');
	if (!part || part.length !== chunk.length) throw new Error(`year ${y}: expected ${chunk.length} Horizons rows, got ${part?.length}`);
	rows.push(...part);
	await sleep(500);
}
const eotCases = rows.map((row) => {
	const f = row.split(',');
	const instantUtcMs = parseTime(f[0]);
	const [h, m, s] = f[3].trim().split(/\s+/).map(Number);
	const utHours = (instantUtcMs % 86_400_000) / 3_600_000;
	return { kind: 'eot', instantUtcMs, lastApparentSolarTime: f[3].trim(), equationOfTimeMin: wrap12(h + m / 60 + s / 3600 - utHours) * 60 };
});

const cases = [...seasonCases, ...eotCases];
const header = (id, name, version, url, thresholds, toleranceMinutes, extra) => ({
	schemaVersion: 1, id, source: { name, version, url },
	recipe: 'node scripts/fixtures/usno-eot-seasons.mjs',
	generatedAt: new Date().toISOString(), ...extra, thresholds, toleranceMinutes
});

const seasonsFixture = {
	...header(
		'usno-eot-seasons',
		'USNO seasons API (equinoxes and solstices, minute resolution) and JPL Horizons local apparent solar time (equation of time)',
		`usno ${usnoVersion}; horizons ${hzVersion}`, `${USNO} ; ${HORIZONS}`, { 'season-target-longitude-deg': 0 }, 5,
		{
			units: { instantUtcMs: 'UTC epoch milliseconds', equationOfTimeMin: 'minutes, positive when the sundial is ahead of mean time', lastApparentSolarTime: 'HH MM SS.ffff at longitude 0, as returned' },
			coordinateType: 'eot: geodetic site at longitude 0, latitude 0 (E does not depend on the site)', datum: 'not applicable to seasons; Horizons reference surface for eot',
			frames: 'seasons: apparent solar ecliptic longitude of date 0, 90, 180, 270; eot: apparent solar time minus UT', correctionMode: 'apparent; UT taken as UTC'
		}
	),
	checksum: checksumOf(cases),
	cases
};
writeFileSync(new URL('../../tests/fixtures/usno-eot-seasons.json', import.meta.url), JSON.stringify(seasonsFixture, null, 1) + '\n');
console.log(`wrote ${cases.length} season and eot cases`);

// ---- synthetic roots: exact roots computed analytically, altitude in degrees, time in epoch ms ----
const T0 = Date.UTC(2026, 5, 1);
const DAY = 86_400_000;

function sineCase(id, rule, { A, B, periodMs, phase0Rad, thresholdDeg, spanMs }) {
	const w = (2 * Math.PI) / periodMs;
	const s = (thresholdDeg - B) / A;
	const base = Math.asin(s);
	const roots = [];
	for (let k = -3; k <= 6; k++) {
		for (const [x, direction] of [[base + 2 * Math.PI * k, 'ascending'], [Math.PI - base + 2 * Math.PI * k, 'descending']]) {
			const t = T0 + (x - phase0Rad) / w;
			if (t >= T0 && t < T0 + spanMs) roots.push({ instantUtcMs: t, direction });
		}
	}
	roots.sort((a, b) => a.instantUtcMs - b.instantUtcMs);
	return { id, rule, fn: { type: 'sine', A, B, periodMs, phase0Rad, originMs: T0 }, thresholdDeg, windowStartMs: T0, windowEndMs: T0 + spanMs, expected: { roots, touches: [] } };
}

// alt(t) = threshold + peak - c * ((t - center) / 60000)^2 : a parabola with its maximum `peak` above the threshold.
function parabolaCase(id, rule, { peak, c, thresholdDeg }) {
	const center = T0 + 3_600_000 + 123_456;
	const roots = [];
	const touches = [];
	if (Math.abs(peak) < 0.005) {
		touches.push(center); // inside the touch band (design rule 4): one touch, never a pair
	} else if (peak > 0) {
		const half = Math.sqrt(peak / c) * 60_000;
		roots.push({ instantUtcMs: center - half, direction: 'ascending' }, { instantUtcMs: center + half, direction: 'descending' });
	}
	return { id, rule, fn: { type: 'parabola', centerMs: center, peakOverThresholdDeg: peak, curvatureDegPerMin2: c }, thresholdDeg, windowStartMs: T0, windowEndMs: T0 + 2 * 3_600_000, expected: { roots, touches } };
}

const synthetic = [
	sineCase('sine-two-days', 'two crossings a day for two days: four roots, alternating direction', { A: 40, B: -10, periodMs: DAY, phase0Rad: 1.0, thresholdDeg: 0, spanMs: 2 * DAY }),
	sineCase('sine-shallow-crossing', 'threshold just under the maximum: two roots close to the extremum', { A: 40, B: -39.9, periodMs: DAY, phase0Rad: 1.3, thresholdDeg: 0, spanMs: DAY }),
	parabolaCase('parabola-narrow-pair', 'pair narrower than the 10 minute sample step, peak well above the touch band', { peak: 0.1, c: 0.01, thresholdDeg: 0 }),
	parabolaCase('parabola-wide-pair', 'pair wider than the sample step', { peak: 0.02, c: 0.0001, thresholdDeg: 0 }),
	parabolaCase('parabola-tangent', 'exact tangent: one touch, no crossing', { peak: 0, c: 0.01, thresholdDeg: 0 }),
	parabolaCase('parabola-inside-touch-band', 'peak 0.003 degrees above the threshold: a touch, never a pair', { peak: 0.003, c: 0.01, thresholdDeg: 0 }),
	parabolaCase('parabola-near-miss', 'peak 0.1 degrees below the threshold: nothing', { peak: -0.1, c: 0.01, thresholdDeg: 0 })
];

const syntheticFixture = {
	...header(
		'synthetic-roots', 'analytic construction (sine and parabola altitude functions)', '1', 'not applicable', { 'touch-band-deg': 0.005 }, 1 / 60,
		{
			units: { instantUtcMs: 'UTC epoch milliseconds', altitude: 'degrees', curvatureDegPerMin2: 'degrees per minute squared' },
			coordinateType: 'not applicable', datum: 'not applicable', frames: 'not applicable; the function is the altitude itself', correctionMode: 'none'
		}
	),
	checksum: checksumOf(synthetic),
	cases: synthetic
};
writeFileSync(new URL('../../tests/fixtures/synthetic-roots.json', import.meta.url), JSON.stringify(syntheticFixture, null, 1) + '\n');
console.log(`wrote ${synthetic.length} synthetic cases`);
