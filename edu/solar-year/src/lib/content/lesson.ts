// The lesson and source records, and the lesson's actions moved to the learner's chosen year.
import lessonData from '#lib/content/lessons/st-lucy.json';
import records from '#lib/content/sources.json';
import { initialState, presetClock, step, type ScenarioAction } from '#lib/scenario/actions.ts';

export type Review = 'candidate' | 'reviewed';

export interface Source {
	id: string;
	title: string;
	author: string;
	edition: string;
	locator: string;
	url: string;
	license: string;
	accessed: string;
}

export interface Claim {
	id: string;
	type: 'physical' | 'historical';
	statementKey: string;
	evidenceIds: string[];
	review: 'documented' | 'plausible' | 'unresolved';
	scope: string;
}

export interface Lesson {
	id: string;
	anchor: { month: number; day: number };
	verse: { cs: string; review: Review };
	senseEn: { text: string; review: Review };
	steps: { id: string; kind: 'ask' | 'observe' | 'vary' | 'explain' | 'transfer' | 'reflect'; actions: ScenarioAction[] }[];
	claimIds: string[];
}

export const ST_LUCY = lessonData as Lesson;
export const SOURCES = records.sources as Source[];
export const CLAIMS = records.claims as Claim[];

export const source = (id: string) => SOURCES.find((s) => s.id === id);

/** The year the lesson file's dates are written in. */
const WRITTEN_FOR = 2026;
/** The December window ends in January, so the last covered December is 2049. */
export const LESSON_YEARS = { first: 2000, last: 2049 };

export function actionsFor(actions: ScenarioAction[], year: number): ScenarioAction[] {
	const shift = year - WRITTEN_FOR;
	const date = (iso: string) => `${Number(iso.slice(0, 4)) + shift}${iso.slice(4)}`;
	return actions.map((a) => {
		if (a.type === 'set-window') return { ...a, fromDate: date(a.fromDate) };
		if (a.type === 'set-baseline') return { ...a, date: date(a.date) };
		if (a.type === 'set-instant') {
			const d = new Date(a.instantUtcMs);
			return { ...a, instantUtcMs: d.setUTCFullYear(d.getUTCFullYear() + shift) };
		}
		return a;
	});
}

/** One line for each lesson action the app would refuse, run the way "Test in the lab" runs them. */
export function invalidActions(lesson: Lesson, year = WRITTEN_FOR): string[] {
	const problems: string[] = [];
	for (const s of lesson.steps) {
		let state = initialState(0, presetClock);
		for (const action of actionsFor(s.actions, year)) {
			const r = step(state, action, presetClock);
			if (r?.ok) state = r.state;
			else problems.push(`${s.id}: ${action.type}: ${r?.error ?? 'unknown action'}`);
		}
	}
	return problems;
}
