// Generates tests/fixtures/horizons-sun.json from the JPL Horizons API.
// Needs network, runs by hand, never in `npm test`. It sends public coordinates and instants only.
// Run from edu/solar-year: node scripts/fixtures/horizons.mjs
import { writeFileSync } from 'node:fs';
import { checksumOf } from '../../tests/fixtures/checksum.mjs';

const API = 'https://ssd.jpl.nasa.gov/api/horizons.api';

// Preset observers: the design's preset table, all eleven, poles included.
const SITES = [
	{ siteId: 'pribram', latitudeDeg: 49.69, longitudeEastDeg: 14.01 },
	{ siteId: 'praha', latitudeDeg: 50.08, longitudeEastDeg: 14.44 },
	{ siteId: 'ostrava', latitudeDeg: 49.82, longitudeEastDeg: 18.26 },
	{ siteId: 'cheb', latitudeDeg: 50.08, longitudeEastDeg: 12.37 },
	{ siteId: 'greenwich', latitudeDeg: 51.48, longitudeEastDeg: 0.0 },
	{ siteId: 'meridian-15e', latitudeDeg: 49.69, longitudeEastDeg: 15.0 },
	{ siteId: 'norway-tromso', latitudeDeg: 69.65, longitudeEastDeg: 18.96 },
	{ siteId: 'equator', latitudeDeg: 0.0, longitudeEastDeg: 15.0 },
	{ siteId: 'australia-melbourne', latitudeDeg: -37.81, longitudeEastDeg: 144.96 },
	{ siteId: 'pole-north', latitudeDeg: 90.0, longitudeEastDeg: 0.0 },
	{ siteId: 'pole-south', latitudeDeg: -90.0, longitudeEastDeg: 0.0 }
];

// Held-out instants. Forty spread over 2000-2049 by a fixed rule, plus named cases: St Lucy noon at Pribram,
// near-zenith Sun at the equator, polar noons and a polar equinox, and a Tromso lower transit in the midnight sun.
const SPREAD = Array.from({ length: 40 }, (_, i) =>
	Date.UTC(2000, 0, 1) + Math.round(i * 466.37 * 86_400_000) + ((i * 7919) % 86_400) * 1000
);
const NAMED = [
	'2026-12-13T10:58:00Z',
	'2026-03-20T11:07:00Z',
	'2026-09-23T10:53:00Z',
	'2026-06-21T12:00:00Z',
	'2026-12-21T12:00:00Z',
	'2026-03-20T14:46:00Z',
	'2026-06-21T22:46:00Z'
].map((s) => Date.parse(s));
const INSTANTS = [...SPREAD, ...NAMED];

const MONTHS = { Jan: 0, Feb: 1, Mar: 2, Apr: 3, May: 4, Jun: 5, Jul: 6, Aug: 7, Sep: 8, Oct: 9, Nov: 10, Dec: 11 };
const jd = (ms) => (ms / 86_400_000 + 2_440_587.5).toFixed(9);

// Horizons prints "2026-Dec-13 10:00:00.003"; the echoed time, not the requested one, is the reference instant.
function parseTime(text) {
	const m = /^\s*(\d{4})-([A-Za-z]{3})-(\d{2}) (\d{2}):(\d{2}):(\d{2})\.(\d{3})/.exec(text);
	if (!m) throw new Error(`unreadable time "${text}"`);
	return Date.UTC(+m[1], MONTHS[m[2]], +m[3], +m[4], +m[5], +m[6], +m[7]);
}

async function ask(params) {
	const url = new URL(API);
	const all = {
		format: 'json', COMMAND: "'10'", OBJ_DATA: "'NO'", MAKE_EPHEM: "'YES'", EPHEM_TYPE: "'OBSERVER'",
		TLIST_TYPE: "'JD'", TLIST: `'${INSTANTS.map(jd).join(' ')}'`, TIME_TYPE: "'UT'",
		ANG_FORMAT: "'DEG'", CSV_FORMAT: "'YES'", TIME_DIGITS: "'FRACSEC'", ...params
	};
	for (const [k, v] of Object.entries(all)) url.searchParams.set(k, v);
	for (let attempt = 1; attempt <= 4; attempt++) {
		try {
			const res = await fetch(url, { signal: AbortSignal.timeout(60_000) });
			if (!res.ok) throw new Error(`HTTP ${res.status}`);
			const body = await res.json();
			const text = body.result ?? '';
			const rows = text.split('$$SOE')[1]?.split('$$EOE')[0]?.trim().split('\n');
			if (!rows || rows.length !== INSTANTS.length) throw new Error(`expected ${INSTANTS.length} rows, got ${rows?.length}\n${text.slice(0, 600)}`);
			return { version: body.signature?.version ?? 'unknown', rows: rows.map((r) => r.split(',')) };
		} catch (err) {
			if (attempt === 4) throw err;
			await new Promise((r) => setTimeout(r, 2000 * attempt));
		}
	}
}

const cases = [];
let version = '';

const geo = await ask({ CENTER: "'500@399'", QUANTITIES: "'2'" });
version = geo.version;
for (const f of geo.rows) {
	cases.push({ kind: 'radec', instantUtcMs: parseTime(f[0]), raDeg: Number(f[3]), decDeg: Number(f[4]) });
}

for (const site of SITES) {
	const obs = await ask({
		CENTER: "'coord@399'", COORD_TYPE: "'GEODETIC'",
		SITE_COORD: `'${site.longitudeEastDeg},${site.latitudeDeg},0'`, QUANTITIES: "'4'"
	});
	for (const f of obs.rows) {
		cases.push({ kind: 'altaz', ...site, instantUtcMs: parseTime(f[0]), azimuthDeg: Number(f[3]), altitudeDeg: Number(f[4]) });
	}
}

if (cases.some((c) => Object.values(c).some((v) => typeof v === 'number' && Number.isNaN(v)))) {
	throw new Error('a reference value did not parse as a number');
}

const fixture = {
	schemaVersion: 1,
	id: 'horizons-sun',
	source: { name: 'JPL Horizons API, target Sun (10), DE441', version, url: API },
	recipe: 'node scripts/fixtures/horizons.mjs',
	generatedAt: new Date().toISOString(),
	units: { instantUtcMs: 'UTC epoch milliseconds', raDeg: 'degrees', decDeg: 'degrees', azimuthDeg: 'degrees clockwise from north', altitudeDeg: 'degrees above the geodetic horizon plane' },
	coordinateType: 'radec: geocentric; altaz: geodetic latitude and east longitude, height 0',
	datum: 'WGS84 reference surface of Horizons (Earth radii 6378.137 and 6356.752 km)',
	frames: 'radec: equator and equinox of date, geocentric; altaz: topocentric horizon, airless',
	correctionMode: 'airless apparent: light-time, gravitational deflection, stellar aberration, precession and nutation; no refraction; topocentric parallax in altaz',
	thresholds: { 'rise-set': -0.8333, civil: -6, nautical: -12, astronomical: -18 },
	toleranceMinutes: 2,
	checksum: checksumOf(cases),
	cases
};

writeFileSync(new URL('../../tests/fixtures/horizons-sun.json', import.meta.url), JSON.stringify(fixture, null, 1) + '\n');
console.log(`wrote ${cases.length} cases`);
