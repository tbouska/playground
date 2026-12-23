import { describe, expect, it } from 'vitest';
import { formatDate, formatNumber, formatTime, parseNumber } from '#lib/clock/format.ts';

describe('parseNumber', () => {
	const value = (lang: 'cs' | 'en', text: string) => {
		const r = parseNumber(lang, text);
		return r.ok ? r.value : r.reason;
	};

	it.each(['cs', 'en'] as const)('accepts_unambiguous_input_in_%s', (lang) => {
		const cases: [string, number][] = [
			['12,5', 12.5], ['12.5', 12.5], ['1 234,5', 1234.5], ['1\u00a0234,5', 1234.5], ['1\u202f234', 1234],
			['1,234.5', 1234.5], ['1,234,567', 1234567], ['-37,81', -37.81], ['\u221237.81', -37.81], ['0,125', 0.125], [' 90 ', 90]
		];
		for (const [text, expected] of cases) expect(value(lang, text), text).toBe(expected);
	});

	it('refuses_an_english_comma_that_could_group_thousands', () => {
		expect(parseNumber('en', '1,234')).toEqual({ ok: false, reason: 'ambiguous', example: '12.5' });
	});

	it('reads_a_czech_comma_as_the_decimal_mark', () => {
		expect(value('cs', '1,234')).toBe(1.234);
		expect(value('cs', '14,421')).toBe(14.421);
	});

	it.each(['', ' ', 'abc', '12,5 m', '1.234,5', '1,2,3', '12 34', '1e3', 'Infinity', '0x10', ',5', '9'.repeat(400)])('refuses_%j_with_a_local_example', (text) => {
		expect(parseNumber('cs', text)).toEqual({ ok: false, reason: 'invalid', example: '12,5' });
	});
});

describe('formats', () => {
	const t = Date.UTC(2026, 11, 13, 15, 4, 5);

	it('writes_numbers_with_the_local_decimal_mark', () => {
		expect([formatNumber('cs', 12.5, 1), formatNumber('en', 12.5, 1)]).toEqual(['12,5', '12.5']);
	});

	it('writes_dates_in_each_language', () => {
		expect([formatDate('cs', t), formatDate('en', t)]).toEqual(['13. prosince 2026', '13 December 2026']);
	});

	it('uses_the_24_hour_clock', () => {
		expect([formatTime('cs', t), formatTime('en', t), formatTime('en', t, 'Europe/Prague', true)]).toEqual(['15:04', '15:04', '16:04:05']);
		expect(formatTime('en', Date.UTC(2026, 11, 13, 0, 0))).toBe('00:00');
	});
});
