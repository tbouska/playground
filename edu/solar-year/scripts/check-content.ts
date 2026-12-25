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

interface LessonRecord {
	id: string;
	verse: { cs: string; review: string };
	senseEn: { text: string; review: string };
	steps: { id: string; kind: string; actions: unknown[] }[];
	claimIds: string[];
}
interface Records {
	sources: object[];
	claims: { id: string; type: string; statementKey: string; evidenceIds: string[]; review: string; scope: string }[];
}

/** Sources that say where the Sun was. A date match with them is no evidence about the history of a saying. */
const ASTRONOMICAL = ['usno-api', 'usno-eqtime', 'jpl-horizons', 'astronomy-engine', 'meeus'];
const KINDS = ['ask', 'observe', 'vary', 'explain', 'transfer', 'reflect'];
const SOURCE_FIELDS = ['id', 'title', 'author', 'edition', 'license', 'accessed'];

/** The message ids a lesson needs in both languages. */
export function lessonKeys(lesson: LessonRecord, records: Records): string[] {
	return [
		...lesson.steps.flatMap((s) => [`lesson.${lesson.id}.${s.id}.title`, `lesson.${lesson.id}.${s.id}.text`]),
		...records.claims.filter((c) => lesson.claimIds.includes(c.id)).map((c) => c.statementKey)
	];
}

/** Schema and id checks of a lesson and the records it cites (REQ-009). Its actions are checked by the lesson test. */
export function checkRecords(lesson: LessonRecord, records: Records): string[] {
	const problems: string[] = [];
	const list = records.sources as Record<string, string>[];
	const sources = new Set(list.map((s) => s.id));
	const claims = new Set(records.claims.map((c) => c.id));
	if (sources.size !== list.length || claims.size !== records.claims.length) problems.push('sources.json: an id is used twice');
	for (const s of list) {
		for (const field of SOURCE_FIELDS) if (!s[field]?.trim()) problems.push(`source ${s.id}: no ${field}`);
		// A printed book may have no address; then the edition and page identify it.
		if (!s.url && !s.locator) problems.push(`source ${s.id}: neither url nor locator`);
	}
	for (const c of records.claims) {
		const at = `claim ${c.id}`;
		if (c.type !== 'physical' && c.type !== 'historical') problems.push(`${at}: unknown type`);
		if (!['documented', 'plausible', 'unresolved'].includes(c.review)) problems.push(`${at}: unknown review status`);
		if (c.review !== 'unresolved' && c.evidenceIds.length === 0) problems.push(`${at}: ${c.review} without evidence`);
		for (const id of c.evidenceIds) if (!sources.has(id)) problems.push(`${at}: unknown source ${id}`);
		if (c.type === 'historical' && c.evidenceIds.some((id) => ASTRONOMICAL.includes(id))) problems.push(`${at}: a historical claim cites an astronomical source`);
		if (c.scope === 'origin' && c.review !== 'unresolved') problems.push(`${at}: the origin of the wording must stay unresolved`);
	}
	for (const id of lesson.claimIds) if (!claims.has(id)) problems.push(`lesson ${lesson.id}: unknown claim ${id}`);
	for (const [name, review] of [['verse', lesson.verse.review], ['senseEn', lesson.senseEn.review]]) {
		if (review !== 'candidate' && review !== 'reviewed') problems.push(`lesson ${lesson.id}: ${name} has no review status`);
	}
	if (!lesson.verse.cs?.trim() || !lesson.senseEn.text?.trim()) problems.push(`lesson ${lesson.id}: verse or sense translation is empty`);
	for (const s of lesson.steps) if (!KINDS.includes(s.kind) || !Array.isArray(s.actions)) problems.push(`lesson ${lesson.id}: step ${s.id} is malformed`);
	return problems;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
	const json = (path: string) => JSON.parse(readFileSync(new URL(`../src/lib/content/${path}.json`, import.meta.url), 'utf8'));
	const lesson = json('lessons/st-lucy') as LessonRecord;
	const records = json('sources') as Records;
	const problems = [...checkRecords(lesson, records), ...checkContent(json('messages/cs'), json('messages/en'), [...REQUIRED, ...lessonKeys(lesson, records)])];
	if (problems.length > 0) {
		console.error(problems.join('\n'));
		process.exit(1);
	}
	console.log('content check passed');
}
