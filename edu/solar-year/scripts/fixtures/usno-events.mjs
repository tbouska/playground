// Generates tests/fixtures/usno-events.json from the USNO rise/set API.
// Needs network, runs by hand, never in `npm test`. It sends public coordinates and dates only.
// Run from edu/solar-year: node scripts/fixtures/usno-events.mjs
import { writeFileSync } from 'node:fs';
import { checksumOf } from '../../tests/fixtures/checksum.mjs';

const API = 'https://aa.usno.navy.mil/api/rstt/oneday';
const TZ_HOURS = 0; // every time is UTC, so comparisons need no zone rules

// Preset observers (decimal degrees, WGS84 as sent; USNO states no datum). Copied from the design's preset table.
const SITES = [
	{ siteId: 'pribram', latitudeDeg: 49.69, longitudeEastDeg: 14.01 },
	{ siteId: 'praha', latitudeDeg: 50.08, longitudeEastDeg: 14.44 },
	{ siteId: 'ostrava', latitudeDeg: 49.82, longitudeEastDeg: 18.26 },
	{ siteId: 'cheb', latitudeDeg: 50.08, longitudeEastDeg: 12.37 },
	{ siteId: 'greenwich', latitudeDeg: 51.48, longitudeEastDeg: 0.0 },
	{ siteId: 'norway-tromso', latitudeDeg: 69.65, longitudeEastDeg: 18.96 },
	{ siteId: 'australia-melbourne', latitudeDeg: -37.81, longitudeEastDeg: 144.96 },
	{ siteId: 'equator', latitudeDeg: 0.0, longitudeEastDeg: 15.0 }
];

// Held-out dates: solstices and equinoxes at both ends of 2000-2050, the St Lucy day, a DST gap and fold day, and scattered days.
const DATES = [
	'2000-03-20', '2000-06-21', '2000-09-22', '2000-12-21',
	'2026-03-20', '2026-06-21', '2026-09-23', '2026-12-21',
	'2050-03-20', '2050-06-21', '2050-09-23', '2050-12-21',
	'2026-12-13', '2026-03-29', '2026-10-25',
	'2007-11-05', '2013-01-15', '2019-02-14', '2038-05-01', '2044-08-10'
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function fetchDay(site, date) {
	const url = `${API}?date=${date}&coords=${site.latitudeDeg},${site.longitudeEastDeg}&tz=${TZ_HOURS}&dst=false`;
	for (let attempt = 1; attempt <= 4; attempt++) {
		try {
			const res = await fetch(url, { signal: AbortSignal.timeout(30_000) });
			if (!res.ok) throw new Error(`HTTP ${res.status}`);
			const body = await res.json();
			const data = body.properties?.data;
			if (!data?.sundata) throw new Error('no sundata in response');
			return { apiversion: body.apiversion, sundata: data.sundata.map(({ phen, time }) => ({ phen, time })) };
		} catch (err) {
			if (attempt === 4) throw new Error(`${site.siteId} ${date}: ${err.message}`);
			await sleep(1000 * attempt);
		}
	}
}

const cases = [];
let apiversion = '';
for (const site of SITES) {
	for (const date of DATES) {
		const { apiversion: v, sundata } = await fetchDay(site, date);
		apiversion = v;
		cases.push({ id: `${site.siteId}:${date}`, ...site, date, tzHours: TZ_HOURS, reference: sundata });
		await sleep(250);
	}
}

const fixture = {
	schemaVersion: 1,
	id: 'usno-events',
	source: { name: 'USNO Astronomical Applications API, rstt/oneday', version: apiversion, url: API },
	recipe: 'node scripts/fixtures/usno-events.mjs',
	generatedAt: new Date().toISOString(),
	units: { time: 'HH:MM UTC, minute resolution, as returned', latitudeDeg: 'degrees north', longitudeEastDeg: 'degrees east' },
	coordinateType: 'geodetic latitude and east longitude as sent',
	datum: 'WGS84 as sent; the service states no datum',
	frames: 'topocentric observer on the surface, apparent Sun',
	correctionMode: 'service standard: 34 arcminute refraction and upper limb for rise and set',
	thresholds: { 'rise-set': -0.8333, civil: -6 },
	toleranceMinutes: 2,
	checksum: checksumOf(cases),
	cases
};

writeFileSync(new URL('../../tests/fixtures/usno-events.json', import.meta.url), JSON.stringify(fixture, null, 1) + '\n');
console.log(`wrote ${cases.length} cases`);
