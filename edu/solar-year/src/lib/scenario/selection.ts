// The wall-clock reading of the selected instant on a row clock, and the way back. Every date and time control uses these.
import { dateAfter, dayBoundaries, offsetMinutes, resolveLocal, type LocalResolution, type RowClock } from '#lib/clock/civil.ts';
import { presetSite } from '#lib/model/coverage.ts';
import { solarNoon } from '#lib/model/noon.ts';
import { createEarthProvider } from '#lib/provider/earth.ts';
import type { ScenarioStore } from '#lib/scenario/store.svelte.ts';
import type { Observer } from '#lib/scenario/types.ts';

const MS_PER_MIN = 60_000;
const MS_PER_DAY = 86_400_000;

export const clockOffset = (c: RowClock, ms: number) => (c.kind === 'civil' ? offsetMinutes(c.zoneId, ms) : c.kind === 'fixed-offset' ? c.offsetMinutes : 0);

/** A clock reading to the nearest minute, without leaving its day: every time on screen is rounded this way. */
export function toMinute(localMs: number): number {
	const rounded = Math.round(localMs / MS_PER_MIN) * MS_PER_MIN;
	return Math.floor(rounded / MS_PER_DAY) === Math.floor(localMs / MS_PER_DAY) ? rounded : rounded - MS_PER_MIN;
}

/** Date (YYYY-MM-DD) and time (HH:MM) that the clock shows at an instant. */
export function wallAt(c: RowClock, ms: number): { date: string; time: string } {
	const iso = new Date(toMinute(ms + clockOffset(c, ms) * MS_PER_MIN)).toISOString();
	return { date: iso.slice(0, 10), time: iso.slice(11, 16) };
}

/** Every control ends here: the window follows the selected day, then the instant changes, as one history entry. */
export function selectInstant(store: ScenarioStore, ms: number, commit = true): void {
	const { date } = wallAt(store.view.rowClock, ms);
	const { fromDate, days } = store.view;
	if (date < fromDate || date > dateAfter(fromDate, days - 1).label) store.dispatch({ type: 'set-window', fromDate: date, days }, false);
	store.dispatch({ type: 'set-instant', instantUtcMs: ms }, commit);
}

/** A typed wall time to an instant: `ok`, or a `gap` or `fold` that the learner must decide. */
export function resolveWall(c: RowClock, date: string, time: string): LocalResolution {
	const [y, mo, d] = date.split('-').map(Number);
	const [h, mi] = time.split(':').map(Number);
	if (c.kind === 'civil') return resolveLocal(c.zoneId, y, mo, d, h, mi);
	return { kind: 'ok', instantMs: Date.UTC(y, mo - 1, d, h, mi) - (c.kind === 'fixed-offset' ? c.offsetMinutes : 0) * MS_PER_MIN };
}

/** The same wall time on another date; a skipped time moves forward, a repeated one takes its first pass. */
export function onDate(c: RowClock, ms: number, date: string): number {
	const r = resolveWall(c, date, wallAt(c, ms).time);
	return r.kind === 'ok' ? r.instantMs : r.kind === 'gap' ? r.nextValidMs : r.firstMs;
}

export function shiftDays(c: RowClock, ms: number, days: number): number {
	const { date } = wallAt(c, ms);
	const to = onDate(c, ms, dateAfter(date, days).label);
	// A skipped calendar day resolves forward, possibly back onto the day left: then pass over it.
	return wallAt(c, to).date === date ? onDate(c, ms, dateAfter(date, days * 2).label) : to;
}

/** Start and end of a calendar day; a skipped day has no length. */
export function dayOf(c: RowClock, date: string): { startMs: number; endMs: number } {
	const [b] = dayBoundaries(c, date, 1);
	return { startMs: b.startMs, endMs: b.endMs ?? b.startMs };
}

/** The upper transit on that calendar day at the observer, or null when there is none. */
export function noonOn(observer: Observer, c: RowClock, date: string): number | null {
	const point = observer.kind === 'custom' ? observer : presetSite(observer.siteId);
	if (!point) return null;
	const provider = createEarthProvider();
	const { startMs, endMs } = dayOf(c, date);
	// A day can last 23 or 25 hours, while solarNoon looks 24 hours ahead: look from both ends.
	for (const from of [startMs, endMs - MS_PER_DAY]) {
		const t = solarNoon(provider, point, from).transitMs;
		if (t !== null && t >= startMs && t < endMs) return t;
	}
	return null;
}
