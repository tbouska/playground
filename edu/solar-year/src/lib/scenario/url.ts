import { parseScenario, parseView, type LinkVersions, type Scenario, type ViewState } from '#lib/scenario/types.ts';

const PREFIX = 'v1=';
/** A link longer than this is not one of ours: refuse it before decoding (a fragment is user-controlled input). */
const MAX_FRAGMENT_CHARS = 8192;

export type VersionDiff = { field: keyof LinkVersions; link: string; current: string }[];
export type DecodeResult =
	| { scenario: Scenario; view: ViewState; lang?: 'cs' | 'en'; versionDiff: VersionDiff }
	| { error: 'unsupported-version' | 'invalid' };

const toBase64Url = (text: string): string => {
	const bytes = new TextEncoder().encode(text);
	let binary = '';
	for (const b of bytes) binary += String.fromCharCode(b);
	return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
};

function fromBase64Url(text: string): string | null {
	if (!/^[A-Za-z0-9_-]*$/.test(text)) return null;
	try {
		const binary = atob(text.replaceAll('-', '+').replaceAll('_', '/'));
		return new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(binary, (c) => c.charCodeAt(0)));
	} catch {
		return null;
	}
}

/** The link fragment: '#v1=' + base64url(JSON {scenario, view, versions, lang}). */
export function encodeScenario(s: Scenario, view: ViewState, v: LinkVersions, lang?: 'cs' | 'en'): string {
	return `#${PREFIX}${toBase64Url(JSON.stringify({ scenario: s, view, versions: v, lang }))}`;
}

/** The same link with another language, or null when the fragment carries no readable scenario. All other fields stay as they are. */
export function withLang(fragment: string, lang: 'cs' | 'en'): string | null {
	const body = fragment.startsWith('#') ? fragment.slice(1) : fragment;
	if (body.length > MAX_FRAGMENT_CHARS || !body.startsWith(PREFIX)) return null;
	const json = fromBase64Url(body.slice(PREFIX.length));
	if (json === null) return null;
	try {
		const raw: unknown = JSON.parse(json);
		if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null;
		return `#${PREFIX}${toBase64Url(JSON.stringify({ ...raw, lang }))}`;
	} catch {
		return null;
	}
}

/**
 * Reads a link fragment. The payload is untrusted: every field is checked and copied, so an invalid link gives an error and
 * never a half-built scenario. `versionDiff` lists the versions the link was made with that differ from the running ones.
 */
export function decodeScenario(fragment: string, current: LinkVersions): DecodeResult {
	const body = fragment.startsWith('#') ? fragment.slice(1) : fragment;
	if (body.length > MAX_FRAGMENT_CHARS) return { error: 'invalid' };
	const version = /^v(\d+)=/.exec(body);
	if (!version) return { error: 'invalid' };
	if (version[1] !== '1') return { error: 'unsupported-version' };

	const json = fromBase64Url(body.slice(PREFIX.length));
	if (json === null) return { error: 'invalid' };
	let raw: unknown;
	try {
		raw = JSON.parse(json);
	} catch {
		return { error: 'invalid' };
	}
	if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return { error: 'invalid' };
	const p = raw as Record<string, unknown>;

	// A scenario that names another schema is a newer or older format than this app reads.
	const sv = (p.scenario as { schemaVersion?: unknown } | null)?.schemaVersion;
	if (typeof sv === 'number' && sv !== 1) return { error: 'unsupported-version' };

	const scenario = parseScenario(p.scenario);
	const view = parseView(p.view);
	const versions = p.versions as Record<string, unknown> | null;
	const lang = p.lang;
	if (!scenario || !view || typeof versions !== 'object' || versions === null) return { error: 'invalid' };
	if (lang !== undefined && lang !== 'cs' && lang !== 'en') return { error: 'invalid' };

	const versionDiff: VersionDiff = [];
	for (const field of ['providerId', 'modelVersion', 'dataVersion'] as const) {
		const link = versions[field];
		if (typeof link !== 'string' || link.length > 200) return { error: 'invalid' };
		if (link !== current[field]) versionDiff.push({ field, link, current: current[field] });
	}
	return { scenario, view, versionDiff, ...(lang ? { lang } : {}) };
}
