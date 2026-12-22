// Generates tests/fixtures/usno-st-lucy.json: USNO rise/set data for every day of the St Lucy window at Pribram.
// Needs network, runs by hand, never in `npm test`. It sends public coordinates and dates only.
// Run from edu/solar-year: node scripts/fixtures/usno-st-lucy.mjs
import { writeFileSync } from 'node:fs';
import { checksumOf } from '../../tests/fixtures/checksum.mjs';

const API = 'https://aa.usno.navy.mil/api/rstt/oneday';
const TZ_HOURS = 0; // every time is UTC, so comparisons need no zone rules
const SITE = { siteId: 'pribram', latitudeDeg: 49.69, longitudeEastDeg: 14.01 };
const FIRST = Date.UTC(2026, 11, 1); // 1 December 2026
const LAST = Date.UTC(2027, 0, 6); // 6 January 2027 (REQ-003.9: the window is 1 December to 6 January)

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function fetchDay(date) {
	const url = `${API}?date=${date}&coords=${SITE.latitudeDeg},${SITE.longitudeEastDeg}&tz=${TZ_HOURS}&dst=false`;
	for (let attempt = 1; attempt <= 4; attempt++) {
		try {
			const res = await fetch(url, { signal: AbortSignal.timeout(30_000) });
			if (!res.ok) throw new Error(`HTTP ${res.status}`);
			const body = await res.json();
			const data = body.properties?.data;
			if (!data?.sundata) throw new Error('no sundata in response');
			return { apiversion: body.apiversion, sundata: data.sundata.map(({ phen, time }) => ({ phen, time })) };
		} catch (err) {
			if (attempt === 4) throw new Error(`${date}: ${err.message}`);
			await sleep(1000 * attempt);
		}
	}
}

const cases = [];
let apiversion = '';
for (let t = FIRST; t <= LAST; t += 86_400_000) {
	const date = new Date(t).toISOString().slice(0, 10);
	const { apiversion: v, sundata } = await fetchDay(date);
	apiversion = v;
	cases.push({ id: `${SITE.siteId}:${date}`, ...SITE, date, tzHours: TZ_HOURS, reference: sundata });
	await sleep(250);
}

const fixture = {
	schemaVersion: 1,
	id: 'usno-st-lucy',
	source: { name: 'USNO Astronomical Applications API, rstt/oneday', version: apiversion, url: API },
	recipe: 'node scripts/fixtures/usno-st-lucy.mjs',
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

writeFileSync(new URL('../../tests/fixtures/usno-st-lucy.json', import.meta.url), JSON.stringify(fixture, null, 1) + '\n');
console.log(`wrote ${cases.length} cases`);
