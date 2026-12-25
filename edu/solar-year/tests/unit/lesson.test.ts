import { describe, expect, it } from 'vitest';
import { actionsFor, CLAIMS, invalidActions, LESSON_YEARS, SOURCES, ST_LUCY, type Claim, type Lesson } from '#lib/content/lesson.ts';
import cs from '#lib/content/messages/cs.json';
import en from '#lib/content/messages/en.json';
import { checkRecords, lessonKeys } from '../../scripts/check-content.ts';

const records = { sources: SOURCES, claims: CLAIMS };
const withClaim = (patch: Partial<Claim>, id = 'st-lucy-origin') => ({ sources: SOURCES, claims: CLAIMS.map((c) => (c.id === id ? { ...c, ...patch } : c)) });

describe('the St Lucy lesson', () => {
	it('matches_the_schema_and_resolves_every_id', () => {
		expect(checkRecords(ST_LUCY, records)).toEqual([]);
		expect(ST_LUCY.steps.map((s) => s.kind)).toEqual(['ask', 'observe', 'vary', 'explain', 'transfer', 'reflect']);
		expect(ST_LUCY.verse).toEqual({ cs: 'Svatá Lucie noci upije, ale dne nepřidá.', review: 'candidate' });
		for (const key of lessonKeys(ST_LUCY, records)) {
			expect(cs, key).toHaveProperty([key]);
			expect(en, key).toHaveProperty([key]);
		}
	});

	it('runs_every_step_action_in_the_first_and_last_covered_year', () => {
		for (const year of [LESSON_YEARS.first, 2026, LESSON_YEARS.last]) expect(invalidActions(ST_LUCY, year)).toEqual([]);
	});

	it('moves_the_dates_to_the_chosen_year', () => {
		const observe = actionsFor(ST_LUCY.steps[1].actions, 2031);
		expect(observe).toContainEqual({ type: 'set-window', fromDate: '2031-12-01', days: 37 });
		expect(observe).toContainEqual({ type: 'set-instant', instantUtcMs: Date.UTC(2031, 11, 13, 11) });
	});

	it('compares_pribram_with_norway_the_equator_and_southern_australia', () => {
		const places = ST_LUCY.steps[2].actions.flatMap((a) => (a.type === 'set-compare' && a.observer?.kind === 'preset' ? [a.observer.siteId] : []));
		expect(places).toEqual(['norway-tromso', 'equator', 'australia-melbourne']);
	});

	it('fails_on_a_step_whose_action_list_is_invalid', () => {
		const broken: Lesson = { ...ST_LUCY, steps: [{ id: 'observe', kind: 'observe', actions: [{ type: 'set-window', fromDate: '2026-12-01', days: 0 }] }] };
		expect(invalidActions(broken)).toEqual([expect.stringContaining('observe: set-window')]);
	});

	it('refuses_an_unknown_claim_or_source_id', () => {
		expect(checkRecords({ ...ST_LUCY, claimIds: ['nope'] }, records)).toContainEqual(expect.stringContaining('nope'));
		expect(checkRecords(ST_LUCY, withClaim({ evidenceIds: ['nope'] }))).toContainEqual(expect.stringContaining('nope'));
	});

	it('refuses_an_origin_story_proved_by_a_date_match', () => {
		expect(checkRecords(ST_LUCY, withClaim({ review: 'plausible', evidenceIds: ['celakovsky-1852'] }))).toContainEqual(expect.stringContaining('origin'));
		expect(checkRecords(ST_LUCY, withClaim({ evidenceIds: ['usno-eqtime'] }))).toContainEqual(expect.stringContaining('astronomical'));
	});

	it('refuses_a_documented_claim_without_evidence_and_a_source_without_a_license', () => {
		expect(checkRecords(ST_LUCY, withClaim({ evidenceIds: [] }, 'st-lucy-printed'))).toContainEqual(expect.stringContaining('evidence'));
		const unlicensed = { claims: CLAIMS, sources: SOURCES.map((s) => (s.id === 'meeus' ? { ...s, license: '' } : s)) };
		expect(checkRecords(ST_LUCY, unlicensed)).toContainEqual(expect.stringContaining('license'));
	});
});
