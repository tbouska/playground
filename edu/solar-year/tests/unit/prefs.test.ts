import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { withLang } from '#lib/scenario/url.ts';
import { loadPrefs, resetPrefs, savePrefs } from '#lib/storage/prefs.ts';

const KEY = 'solar-year:prefs';
let store: Map<string, string>;
let blocked: boolean;

beforeEach(() => {
	store = new Map();
	blocked = false;
	const guard = () => {
		if (blocked) throw new Error('blocked');
	};
	vi.stubGlobal('localStorage', {
		getItem: (k: string) => (guard(), store.get(k) ?? null),
		setItem: (k: string, v: string) => (guard(), void store.set(k, v)),
		removeItem: (k: string) => (guard(), void store.delete(k))
	});
});
afterEach(() => {
	blocked = false;
	resetPrefs();
	vi.unstubAllGlobals();
});

describe('preferences', () => {
	const DEFAULTS = { v: 1, lang: 'cs', clock24h: true, magnify: 10 };

	it('starts_in_czech', () => {
		expect(loadPrefs()).toEqual(DEFAULTS);
	});

	it('keeps_a_saved_choice_under_its_key', () => {
		savePrefs({ v: 1, lang: 'en', clock24h: true, magnify: 25 });
		expect(JSON.parse(store.get(KEY)!)).toEqual({ v: 1, lang: 'en', clock24h: true, magnify: 25 });
		expect(loadPrefs().lang).toBe('en');
	});

	it.each(['not json', 'null', '[]', '{"v":2,"lang":"en"}'])('ignores_the_record_%s', (text) => {
		store.set(KEY, text);
		expect(loadPrefs()).toEqual(DEFAULTS);
	});

	it('takes_only_valid_fields', () => {
		store.set(KEY, '{"v":1,"lang":"de","magnify":5000,"extra":1}');
		expect(loadPrefs()).toEqual(DEFAULTS);
	});

	it('keeps_the_choice_in_memory_when_storage_fails', () => {
		blocked = true;
		savePrefs({ ...loadPrefs(), lang: 'en' });
		expect(loadPrefs().lang).toBe('en');
	});

	it('resets_only_its_own_key', () => {
		store.set('other-app', 'x');
		savePrefs({ ...loadPrefs(), lang: 'en' });
		resetPrefs();
		expect([...store.keys()]).toEqual(['other-app']);
		expect(loadPrefs()).toEqual(DEFAULTS);
	});
});

describe('language in a link', () => {
	const link = (payload: unknown) => `#v1=${Buffer.from(JSON.stringify(payload)).toString('base64url')}`;
	const read = (hash: string) => JSON.parse(Buffer.from(hash.slice(4), 'base64url').toString());

	it('changes_the_language_and_nothing_else', () => {
		const payload = { scenario: { instantUtcMs: 5 }, view: { panel: 'summary' }, versions: { modelVersion: 'old' }, lang: 'en' };
		expect(read(withLang(link(payload), 'cs')!)).toEqual({ ...payload, lang: 'cs' });
	});

	it.each(['', '#top', '#v2=abc', '#v1=!!', link([1]), `#v1=${'A'.repeat(9000)}`])('leaves_the_fragment_%#_alone', (hash) => {
		expect(withLang(hash, 'en')).toBeNull();
	});
});
