import { describe, expect, it } from 'vitest';
import { t } from '#lib/content/i18n.ts';
import cs from '#lib/content/messages/cs.json';
import en from '#lib/content/messages/en.json';
import { checkContent } from '../../scripts/check-content.ts';

describe('messages', () => {
	it('uses_czech_plural_forms', () => {
		expect([1, 2, 5, 1.5].map((count) => t('cs', 'count.days', { count }))).toEqual(['1 den', '2 dny', '5 dní', '1,5 dne']);
	});

	it('uses_english_plural_forms', () => {
		expect([1, 2].map((count) => t('en', 'count.days', { count }))).toEqual(['1 day', '2 days']);
	});

	it('fills_named_variables', () => {
		expect(t('en', 'input.invalid-number', { example: '12.5' })).toBe('Enter a number, for example 12.5.');
	});
});

describe('content check', () => {
	const without = (c: Record<string, string>, id: string) => Object.fromEntries(Object.entries(c).filter(([k]) => k !== id));

	it('passes_the_shipped_catalogs', () => {
		expect(checkContent(cs, en)).toEqual([]);
	});

	it('fails_on_a_key_removed_from_one_language', () => {
		expect(checkContent(cs, without(en, 'term.analemma'))).toEqual(['term.analemma: missing in en']);
	});

	it('fails_on_a_safety_string_removed_from_both_languages', () => {
		expect(checkContent(without(cs, 'safety.sun'), without(en, 'safety.sun'))).toEqual(['safety.sun: missing in cs and en']);
	});

	it('fails_on_a_placeholder_mismatch', () => {
		const broken = { ...en, 'input.invalid-number': 'Enter a number like {sample}.' };
		expect(checkContent(cs, broken)).toEqual([expect.stringContaining('input.invalid-number: placeholders differ')]);
	});

	it('fails_on_invalid_message_syntax', () => {
		expect(checkContent(cs, { ...en, 'count.days': '{count, plural, one {day}' })).toEqual([expect.stringContaining('invalid message syntax')]);
	});
});
