// Display formats and typed numbers (REQ-011.5). Digits line up through the `tabular-nums` class of app.css.
import { LOCALE, type Lang } from '#lib/content/i18n.ts';

export function formatNumber(lang: Lang, value: number, fractionDigits = 0): string {
	return new Intl.NumberFormat(LOCALE[lang], { minimumFractionDigits: fractionDigits, maximumFractionDigits: fractionDigits }).format(value);
}

/** A date in a zone. A local reading that is already shifted by its offset (`ClockReadout.localMs`) uses the default, UTC. */
export function formatDate(lang: Lang, ms: number, timeZone = 'UTC'): string {
	return new Intl.DateTimeFormat(LOCALE[lang], { day: 'numeric', month: 'long', year: 'numeric', timeZone }).format(ms);
}

/** A 24-hour time in a zone, hours and minutes, with seconds on request. */
export function formatTime(lang: Lang, ms: number, timeZone = 'UTC', seconds = false): string {
	return new Intl.DateTimeFormat(LOCALE[lang], {
		hour: '2-digit', minute: '2-digit', second: seconds ? '2-digit' : undefined, hourCycle: 'h23', timeZone
	}).format(ms);
}

/** A UTC offset such as `UTC+01:00`; fractions of a minute are rounded. */
export function formatOffset(minutes: number): string {
	const m = Math.abs(Math.round(minutes));
	const pad = (n: number) => String(n).padStart(2, '0');
	return `UTC${Math.round(minutes) < 0 ? '−' : '+'}${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
}

export const NUMBER_EXAMPLE: Record<Lang, string> = { cs: '12,5', en: '12.5' };

export type ParsedNumber = { ok: true; value: number } | { ok: false; reason: 'invalid' | 'ambiguous'; example: string };

/**
 * A typed number. A comma is the Czech decimal mark. In English, `1,234` could be one thousand or 1.234, so it is refused;
 * forms that can only mean one thing (`12,5`, `1,234.5`, `1,234,567`, `1 234,5`) are accepted in both languages.
 */
export function parseNumber(lang: Lang, text: string): ParsedNumber {
	const fail = (reason: 'invalid' | 'ambiguous'): ParsedNumber => ({ ok: false, reason, example: NUMBER_EXAMPLE[lang] });
	// \s also matches the no-break spaces that Intl puts between thousands.
	const s = text.trim().replace(/\u2212/g, '-').replace(/\s/g, ' ');

	let plain: string;
	if (/^[+-]?\d+(\.\d+)?$/.test(s)) plain = s;
	else if (/^[+-]?\d{1,3}( \d{3})+([.,]\d+)?$/.test(s)) plain = s.replace(/ /g, '').replace(',', '.');
	else if (/^[+-]?[1-9]\d{0,2}((,\d{3})+\.\d+|(,\d{3}){2,})$/.test(s)) plain = s.replace(/,/g, '');
	else if (/^[+-]?\d+,\d+$/.test(s)) {
		if (lang === 'en' && /^[+-]?[1-9]\d{0,2},\d{3}$/.test(s)) return fail('ambiguous');
		plain = s.replace(',', '.');
	} else return fail('invalid');

	const value = Number(plain);
	return Number.isFinite(value) ? { ok: true, value } : fail('invalid');
}
