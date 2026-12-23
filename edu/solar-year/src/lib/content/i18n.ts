import IntlMessageFormat from 'intl-messageformat';
import cs from '#lib/content/messages/cs.json';
import en from '#lib/content/messages/en.json';

export type Lang = 'cs' | 'en';
export type MessageId = keyof typeof cs;

/** The formatting locale of each UI language. Time zone, units and calendar are set elsewhere, never from the language. */
export const LOCALE: Record<Lang, string> = { cs: 'cs-CZ', en: 'en-GB' };

const messages: Record<Lang, Record<MessageId, string>> = { cs, en };
const cache = new Map<string, IntlMessageFormat>();

/** A message by its stable ID, with ICU plural and select rules of the language. */
export function t(lang: Lang, id: MessageId, values?: Record<string, string | number>): string {
	const key = `${lang}:${id}`;
	let f = cache.get(key);
	if (!f) cache.set(key, (f = new IntlMessageFormat(messages[lang][id], LOCALE[lang])));
	return f.format(values) as string;
}
