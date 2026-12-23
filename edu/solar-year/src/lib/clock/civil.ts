/** The clocks a learner can read (REQ-005). Civil clocks come from the time zone database of the runtime. */
export type Clock =
	| { kind: 'civil'; zoneId: string }
	| { kind: 'fixed-offset'; offsetMinutes: number }
	| { kind: 'local-mean-solar' }
	| { kind: 'apparent-solar' }
	| { kind: 'earth-utc' };

/** The clocks whose day has a start and an end on the time line (a row can be drawn on them). */
export type RowClock = Extract<Clock, { kind: 'civil' | 'fixed-offset' | 'earth-utc' }>;

const MS_PER_MIN = 60_000;
const MS_PER_DAY = 86_400_000;

const formatters = new Map<string, Intl.DateTimeFormat>();
function formatterFor(zoneId: string): Intl.DateTimeFormat {
	let f = formatters.get(zoneId);
	if (!f) {
		// Throws a RangeError for an unknown zone: the caller shows that, nothing is guessed.
		f = new Intl.DateTimeFormat('en-US', { timeZone: zoneId, timeZoneName: 'longOffset' });
		formatters.set(zoneId, f);
	}
	return f;
}

/** "GMT", "GMT+01:00", "GMT-03:30", "GMT+05:45" (some runtimes use U+2212 for the minus sign). */
const OFFSET = /^GMT(?:([+\u2212-])(\d{1,2})(?::(\d{2}))?(?::(\d{2}))?)?$/;

/** UTC offset of a zone at an instant, in minutes east of UTC. */
export function offsetMinutes(zoneId: string, tMs: number): number {
	const name = formatterFor(zoneId).formatToParts(new Date(tMs)).find((p) => p.type === 'timeZoneName')?.value ?? '';
	const m = OFFSET.exec(name);
	if (!m) throw new Error(`unreadable UTC offset "${name}" for zone ${zoneId}`);
	if (!m[1]) return 0;
	const minutes = Number(m[2]) * 60 + Number(m[3] ?? 0) + Number(m[4] ?? 0) / 60;
	return m[1] === '+' ? minutes : -minutes;
}

/** The smaller of the 1 January and 1 July offsets of the year: standard time, whichever hemisphere. */
export function standardOffsetMinutes(zoneId: string, year: number): number {
	return Math.min(offsetMinutes(zoneId, Date.UTC(year, 0, 1)), offsetMinutes(zoneId, Date.UTC(year, 6, 1)));
}

export type LocalResolution =
	| { kind: 'ok'; instantMs: number }
	| { kind: 'gap'; nextValidMs: number }
	| { kind: 'fold'; firstMs: number; secondMs: number };

/** The first instant in (loMs, hiMs] whose offset differs from the offset at loMs. Assumes one change inside the span. */
function transitionBetween(zoneId: string, loMs: number, hiMs: number): number {
	const before = offsetMinutes(zoneId, loMs);
	let lo = loMs;
	let hi = hiMs;
	while (hi - lo > 1) {
		const mid = Math.floor((lo + hi) / 2);
		if (offsetMinutes(zoneId, mid) === before) lo = mid;
		else hi = mid;
	}
	return hi;
}

/** The clock change inside [startMs, endMs): its instant and the offsets before and after, or null when there is none. */
export function offsetChange(zoneId: string, startMs: number, endMs: number): { atMs: number; fromMin: number; toMin: number } | null {
	const fromMin = offsetMinutes(zoneId, startMs);
	const toMin = offsetMinutes(zoneId, endMs - 1);
	return fromMin === toMin ? null : { atMs: transitionBetween(zoneId, startMs, endMs - 1), fromMin, toMin };
}

/**
 * Wall-clock time in a zone to an instant. A wall time skipped by a clock change is a `gap` (the next valid instant is the
 * change itself); a wall time shown twice is a `fold` with both instants. Months are 1 to 12.
 */
export function resolveLocal(zoneId: string, y: number, mo: number, d: number, h: number, mi: number): LocalResolution {
	const wallAsUtc = Date.UTC(y, mo - 1, d, h, mi);
	// The offset a day before and a day after the wall time brackets every change that can touch it. Each offset gives a
	// candidate instant; a candidate is real only when the zone really has that offset there.
	const offsets = new Set([offsetMinutes(zoneId, wallAsUtc - MS_PER_DAY), offsetMinutes(zoneId, wallAsUtc + MS_PER_DAY)]);
	const real = [...offsets]
		.map((o) => ({ o, t: wallAsUtc - o * MS_PER_MIN }))
		.filter(({ o, t }) => offsetMinutes(zoneId, t) === o)
		.map(({ t }) => t)
		.sort((a, b) => a - b);
	if (real.length === 1) return { kind: 'ok', instantMs: real[0] };
	if (real.length >= 2) return { kind: 'fold', firstMs: real[0], secondMs: real[real.length - 1] };
	return { kind: 'gap', nextValidMs: transitionBetween(zoneId, wallAsUtc - 2 * MS_PER_DAY, wallAsUtc + 2 * MS_PER_DAY) };
}

export interface DayBoundary {
	label: string; // YYYY-MM-DD
	startMs: number;
	/** null for a calendar day the clock skipped (it has no duration). */
	endMs: number | null;
	skipped?: true;
}

const pad = (n: number, w = 2) => String(n).padStart(w, '0');
/** Calendar date `index` days after a YYYY-MM-DD date, by calendar arithmetic only. */
export function dateAfter(date: string, index: number): { y: number; mo: number; d: number; label: string } {
	const [y, mo, d] = date.split('-').map(Number);
	const t = new Date(Date.UTC(y, mo - 1, d + index));
	const ny = t.getUTCFullYear();
	const nmo = t.getUTCMonth() + 1;
	const nd = t.getUTCDate();
	return { y: ny, mo: nmo, d: nd, label: `${pad(ny, 4)}-${pad(nmo)}-${pad(nd)}` };
}

/** Start of a calendar day on a clock: local midnight, or the first valid instant after it (gap), or its first occurrence (fold). */
function dayStart(clock: RowClock, y: number, mo: number, d: number): number {
	if (clock.kind === 'earth-utc') return Date.UTC(y, mo - 1, d);
	if (clock.kind === 'fixed-offset') return Date.UTC(y, mo - 1, d) - clock.offsetMinutes * MS_PER_MIN;
	const r = resolveLocal(clock.zoneId, y, mo, d, 0, 0);
	return r.kind === 'ok' ? r.instantMs : r.kind === 'gap' ? r.nextValidMs : r.firstMs;
}

/**
 * Rows for `days` calendar days from `fromDate` (YYYY-MM-DD). A row ends where the next calendar day starts, so a day with a
 * clock change is 23 or 25 hours long. A day the clock skipped entirely (Pacific/Apia, 30 December 2011) has a start and no end.
 */
export function dayBoundaries(clock: RowClock, fromDate: string, days: number): DayBoundary[] {
	if (!Number.isInteger(days) || days < 0) throw new RangeError(`days must be a non-negative integer, got ${days}`);
	const starts = Array.from({ length: days + 1 }, (_, i) => {
		const day = dateAfter(fromDate, i);
		return { label: day.label, startMs: dayStart(clock, day.y, day.mo, day.d) };
	});
	return starts.slice(0, days).map((s, i) => {
		const endMs = starts[i + 1].startMs;
		return endMs === s.startMs ? { label: s.label, startMs: s.startMs, endMs: null, skipped: true as const } : { label: s.label, startMs: s.startMs, endMs };
	});
}
