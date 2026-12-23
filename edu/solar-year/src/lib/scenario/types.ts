import type { Clock, RowClock } from '#lib/clock/civil.ts';

/** The teaching variants of the Sun (T-030 owns their models; the union lives here until it lands). */
export const EARTH_VARIANTS = ['real', 'circular', 'zero-tilt', 'circular-zero-tilt'] as const;
export type EarthVariant = (typeof EARTH_VARIANTS)[number];

export type Observer =
	| { kind: 'preset'; siteId: string }
	| { kind: 'custom'; bodyId: 'earth'; latitudeDeg: number; longitudeEastDeg: number; datumId: 'wgs84'; heightM: number; poleMeridianEastDeg?: number };
export type Physics = { kind: 'real'; bodyId: 'earth'; profileId: 'earth-2000-2050'; variant: EarthVariant };
export type CalendarView = { kind: 'proleptic-gregorian' };

export interface Scenario {
	schemaVersion: 1;
	instantUtcMs: number;
	observer: Observer;
	physics: Physics;
	clock: Clock;
	calendar: CalendarView;
	layerProfileId: 'earth-standard';
}

export interface LinkVersions {
	providerId: string;
	modelVersion: string;
	dataVersion: string;
}

export interface ViewState {
	fromDate: string; // YYYY-MM-DD on the row clock
	days: number;
	rowClock: RowClock;
	baselineDate?: string;
	magnifyK: number;
	panel: string;
	compare: Observer[];
}

export const MAX_COMPARE = 3;
export const MAX_DAYS = 366;

// Everything below checks untrusted input (a pasted link) and returns a clean copy of the known fields, or null.
// Unknown keys are dropped, so a hostile payload cannot smuggle a key such as __proto__ into the state.
const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
export const isNum = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);
export const isSlug = (x: unknown): x is string => typeof x === 'string' && /^[a-z0-9][a-z0-9-]{0,31}$/.test(x);

let zones: Set<string> | undefined;
/** True for a zone the runtime lists (`Intl.supportedValuesOf('timeZone')`). */
export const isKnownZone = (id: unknown): id is string => typeof id === 'string' && (zones ??= new Set(Intl.supportedValuesOf('timeZone'))).has(id);

export function isDateString(x: unknown): x is string {
	if (typeof x !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(x)) return false;
	const [y, m, d] = x.split('-').map(Number);
	return new Date(Date.UTC(y, m - 1, d)).toISOString().slice(0, 10) === x;
}

export function parseClock(x: unknown): Clock | null {
	if (!isObj(x)) return null;
	switch (x.kind) {
		case 'civil':
			return isKnownZone(x.zoneId) ? { kind: 'civil', zoneId: x.zoneId } : null;
		case 'fixed-offset':
			return isNum(x.offsetMinutes) && Number.isInteger(x.offsetMinutes) && x.offsetMinutes >= -720 && x.offsetMinutes <= 840
				? { kind: 'fixed-offset', offsetMinutes: x.offsetMinutes }
				: null;
		case 'local-mean-solar':
		case 'apparent-solar':
		case 'earth-utc':
			return { kind: x.kind };
		default:
			return null;
	}
}

export function parseRowClock(x: unknown): RowClock | null {
	const c = parseClock(x);
	return c && (c.kind === 'civil' || c.kind === 'fixed-offset' || c.kind === 'earth-utc') ? c : null;
}

export function parseObserver(x: unknown): Observer | null {
	if (!isObj(x)) return null;
	if (x.kind === 'preset') return isSlug(x.siteId) ? { kind: 'preset', siteId: x.siteId } : null;
	if (x.kind !== 'custom' || x.bodyId !== 'earth' || x.datumId !== 'wgs84') return null;
	if (!isNum(x.latitudeDeg) || x.latitudeDeg < -90 || x.latitudeDeg > 90) return null;
	if (!isNum(x.longitudeEastDeg) || x.longitudeEastDeg < -180 || x.longitudeEastDeg >= 180) return null;
	if (!isNum(x.heightM) || x.heightM < -500 || x.heightM > 9000) return null;
	if (x.poleMeridianEastDeg !== undefined && (!isNum(x.poleMeridianEastDeg) || x.poleMeridianEastDeg < -180 || x.poleMeridianEastDeg >= 180)) return null;
	return {
		kind: 'custom', bodyId: 'earth', latitudeDeg: x.latitudeDeg, longitudeEastDeg: x.longitudeEastDeg, datumId: 'wgs84', heightM: x.heightM,
		...(x.poleMeridianEastDeg !== undefined ? { poleMeridianEastDeg: x.poleMeridianEastDeg as number } : {})
	};
}

/** A custom observer has no default zone, so it needs a civil clock with a known zone or a fixed offset (T-018 clock rules). */
export const clockFitsObserver = (o: Observer, c: Clock) => o.kind === 'preset' || c.kind === 'civil' || c.kind === 'fixed-offset';

/** Far wider than the covered years, and narrow enough that every date stays a four-digit year on any clock. */
export const isInstant = (x: unknown): x is number => isNum(x) && x >= Date.UTC(1900, 0, 1) && x < Date.UTC(2200, 0, 1);

export function parseScenario(x: unknown): Scenario | null {
	if (!isObj(x) || x.schemaVersion !== 1 || !isInstant(x.instantUtcMs)) return null;
	const observer = parseObserver(x.observer);
	const clock = parseClock(x.clock);
	const p = x.physics;
	if (!observer || !clock || !isObj(p) || !isObj(x.calendar)) return null;
	if (p.kind !== 'real' || p.bodyId !== 'earth' || p.profileId !== 'earth-2000-2050' || !EARTH_VARIANTS.includes(p.variant as EarthVariant)) return null;
	if (x.calendar.kind !== 'proleptic-gregorian' || x.layerProfileId !== 'earth-standard') return null;
	if (!clockFitsObserver(observer, clock)) return null;
	return {
		schemaVersion: 1, instantUtcMs: x.instantUtcMs, observer,
		physics: { kind: 'real', bodyId: 'earth', profileId: 'earth-2000-2050', variant: p.variant as EarthVariant },
		clock, calendar: { kind: 'proleptic-gregorian' }, layerProfileId: 'earth-standard'
	};
}

export function parseView(x: unknown): ViewState | null {
	if (!isObj(x) || !isDateString(x.fromDate) || !isNum(x.days) || !Number.isInteger(x.days) || x.days < 1 || x.days > MAX_DAYS) return null;
	const rowClock = parseRowClock(x.rowClock);
	if (!rowClock || !isNum(x.magnifyK) || x.magnifyK < 1 || x.magnifyK > 1000 || !isSlug(x.panel)) return null;
	if (x.baselineDate !== undefined && !isDateString(x.baselineDate)) return null;
	if (!Array.isArray(x.compare) || x.compare.length > MAX_COMPARE) return null;
	const compare = x.compare.map(parseObserver);
	if (compare.some((o) => o === null)) return null;
	return {
		fromDate: x.fromDate, days: x.days, rowClock, magnifyK: x.magnifyK, panel: x.panel, compare: compare as Observer[],
		...(x.baselineDate !== undefined ? { baselineDate: x.baselineDate } : {})
	};
}

export const sameClock = (a: Clock, b: Clock) => JSON.stringify(a) === JSON.stringify(b);
export const isEarthVariant = (x: unknown): x is EarthVariant => EARTH_VARIANTS.includes(x as EarthVariant);
