// Fails the build when the Czech and English catalogs do not match (REQ-011.3, .4). Run: node scripts/check-content.ts
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import IntlMessageFormat from 'intl-messageformat';

export type Catalog = Record<string, string>;

/** Strings that must exist even if both catalogs drop them together. Add each new safety or lesson string here. */
export const REQUIRED = ['app.title', 'safety.sun', 'screen.start', 'screen.calendar', 'screen.light-time', 'screen.world-lab', 'screen.fieldwork'];

/** "name:type" of every variable and tag in a message. Throws on invalid ICU syntax. */
function placeholders(message: string): string {
	const found = new Set<string>();
	const walk = (nodes: unknown[]) => {
		for (const node of nodes as { type: number; value: string; options?: Record<string, { value: unknown[] }>; children?: unknown[] }[]) {
			// Types 0 (literal text) and 7 (the # of a plural) name nothing.
			if (node.type !== 0 && node.type !== 7) found.add(`${node.value}:${node.type}`);
			for (const option of Object.values(node.options ?? {})) walk(option.value);
			if (node.children) walk(node.children);
		}
	};
	walk(new IntlMessageFormat(message, 'en').getAst());
	return [...found].sort().join(' ');
}

/** Returns one line for each problem; an empty list means the catalogs pass. */
export function checkContent(cs: Catalog, en: Catalog, required: string[] = REQUIRED): string[] {
	const problems: string[] = [];
	for (const id of [...new Set([...required, ...Object.keys(cs), ...Object.keys(en)])].sort()) {
		const missing = Object.entries({ cs, en }).filter(([, c]) => !c[id]?.trim()).map(([lang]) => lang);
		if (missing.length > 0) {
			problems.push(`${id}: missing in ${missing.join(' and ')}`);
			continue;
		}
		try {
			const [a, b] = [placeholders(cs[id]), placeholders(en[id])];
			if (a !== b) problems.push(`${id}: placeholders differ (cs "${a}", en "${b}")`);
		} catch (e) {
			problems.push(`${id}: invalid message syntax (${(e as Error).message})`);
		}
	}
	return problems;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
	const read = (lang: string): Catalog => JSON.parse(readFileSync(new URL(`../src/lib/content/messages/${lang}.json`, import.meta.url), 'utf8'));
	const problems = checkContent(read('cs'), read('en'));
	if (problems.length > 0) {
		console.error(problems.join('\n'));
		process.exit(1);
	}
	console.log('content check passed');
}
