// Language and display choices in one small versioned record (REQ-013.5). boot.js reads the same key before first paint.
export interface Prefs {
	v: 1;
	lang: 'cs' | 'en';
	clock24h: true;
	magnify: number;
}

const KEY = 'solar-year:prefs';
const defaults = (): Prefs => ({ v: 1, lang: 'cs', clock24h: true, magnify: 10 });

/** Choices that storage refused (full, blocked): kept for this visit (REQ-013.6). */
let unsaved: Prefs | null = null;

export function loadPrefs(): Prefs {
	if (unsaved) return { ...unsaved };
	const prefs = defaults();
	try {
		// The record is user-editable: take each known field only when it is valid.
		const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null');
		if (raw?.v !== 1) return prefs;
		if (raw.lang === 'cs' || raw.lang === 'en') prefs.lang = raw.lang;
		if (typeof raw.magnify === 'number' && raw.magnify >= 1 && raw.magnify <= 1000) prefs.magnify = raw.magnify;
	} catch {
		// blocked storage or damaged text: the defaults apply
	}
	return prefs;
}

export function savePrefs(p: Prefs): void {
	try {
		localStorage.setItem(KEY, JSON.stringify(p));
		unsaved = null;
	} catch {
		unsaved = { ...p };
	}
}

/** Clears the preferences only; lesson progress has its own reset (REQ-013.7). */
export function resetPrefs(): void {
	unsaved = null;
	try {
		localStorage.removeItem(KEY);
	} catch {
		// storage is blocked, so it holds no record to clear
	}
}
