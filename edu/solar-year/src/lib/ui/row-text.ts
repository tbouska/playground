// The words for a day row, shared by the strips and the table so they cannot disagree. It reads events and computes none.
import { offsetChange, type RowClock } from '#lib/clock/civil.ts';
import { formatDate, formatOffset, formatTime } from '#lib/clock/format.ts';
import { t, type Lang, type MessageId } from '#lib/content/i18n.ts';
import type { SolarEvent } from '#lib/model/events.ts';
import type { DayRow } from '#lib/model/rows.ts';
import { wallAt } from '#lib/scenario/selection.ts';

export const COLUMNS = [
	'astro-dawn', 'nautical-dawn', 'civil-dawn', 'sunrise', 'noon', 'sunset', 'civil-dusk', 'nautical-dusk', 'astro-dusk'
] as const;
export type Column = (typeof COLUMNS)[number];

const BY_THRESHOLD: Record<string, [Column, Column]> = {
	'rise-set': ['sunrise', 'sunset'], civil: ['civil-dawn', 'civil-dusk'], nautical: ['nautical-dawn', 'nautical-dusk'], astronomical: ['astro-dawn', 'astro-dusk']
};

/** The column an event belongs to; a touch is not a crossing and has none (the row status reports it). */
export function columnOf(e: SolarEvent): Column | null {
	if (e.category === 'upper-transit') return 'noon';
	if (e.category !== 'crossing' || !e.threshold) return null;
	return BY_THRESHOLD[e.threshold]?.[e.direction === 'ascending' ? 0 : 1] ?? null;
}

export const eventName = (lang: Lang, c: Column) => t(lang, `event.${c}` as MessageId);
export const eventsIn = (row: DayRow, c: Column) => row.events.filter((e) => columnOf(e) === c);
export const timesIn = (row: DayRow, c: Column, clock: RowClock) => eventsIn(row, c).map((e) => wallAt(clock, e.instantUtcMs).time).join(', ') || '–';
export const dayName = (lang: Lang, label: string) => formatDate(lang, Date.parse(label));

export interface SunTimes {
	/** Milliseconds after midnight of the row's date, on the UTC offset asked for. */
	rise: number;
	set: number;
}

/**
 * The one sunrise and the one sunset of a row, in that order, or null when the row has no such pair to compare. Rows that are
 * compared must use one offset, the reference day's: then a clock change does not show as a solar shift.
 */
export function sunTimes(row: DayRow, offsetMin: number): SunTimes | null {
	const [rise, set] = (['sunrise', 'sunset'] as const).map((c) => {
		const found = eventsIn(row, c);
		return found.length === 1 ? found[0].instantUtcMs - Date.parse(row.label) + offsetMin * 60_000 : null;
	});
	return rise !== null && set !== null && rise < set ? { rise, set } : null;
}

/** The row the shifts are measured from: the chosen one while the window holds it, else the first. */
export const referenceRow = (rows: DayRow[], label: string | undefined) => rows.find((r) => r.label === label) ?? rows[0];

/** Signed shift against the reference, in whole minutes. */
export function shift(lang: Lang, ms: number): string {
	const m = Math.round(ms / 60_000);
	return t(lang, 'row.shift', { sign: m === 0 ? '±' : m > 0 ? '+' : '−', m: Math.abs(m) });
}

export function duration(lang: Lang, seconds: number): string {
	const total = Math.round(seconds / 60);
	return t(lang, 'row.duration', { h: Math.floor(total / 60), m: total % 60 });
}

/** Signed change of daylight from the row before, in minutes and seconds. */
export function change(lang: Lang, seconds: number | null): string {
	if (seconds === null) return '–';
	const s = Math.round(Math.abs(seconds));
	const sign = s === 0 ? '±' : seconds > 0 ? '+' : '−';
	return t(lang, 'row.change', { sign, m: Math.floor(s / 60), s: s % 60 });
}

/** What a learner should know about the row: why something is missing, or a day that is not 24 hours long. */
export function rowNote(lang: Lang, row: DayRow, clock: RowClock): string {
	const notes: string[] = [];
	if (row.status !== 'ok') notes.push(t(lang, `row.status.${row.status}` as MessageId));
	const moved = clock.kind === 'civil' && row.status !== 'skipped-date' ? offsetChange(clock.zoneId, row.startMs, row.endMs) : null;
	if (moved) {
		const local = (offsetMin: number) => formatTime(lang, moved.atMs + offsetMin * 60_000);
		const forward = moved.toMin > moved.fromMin;
		notes.push(t(lang, forward ? 'row.skipped' : 'row.repeated', {
			hours: row.elapsedS / 3600,
			from: local(forward ? moved.fromMin : moved.toMin),
			to: local(forward ? moved.toMin : moved.fromMin),
			before: formatOffset(moved.fromMin),
			after: formatOffset(moved.toMin)
		}));
	}
	return notes.join(' ');
}
