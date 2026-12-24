import { describe, expect, it } from 'vitest';
import { buildRows } from '#lib/model/rows.ts';
import { sunAltAz } from '#lib/model/geometry.ts';
import { initialState, step } from '#lib/scenario/actions.ts';
import type { Observer, Scenario } from '#lib/scenario/types.ts';
import { createCoordinator, createResultSwap, type Transport } from '#lib/worker/coordinator.ts';
import { computeStream, createContext, fingerprintOf, type StreamOptions } from '#lib/worker/compute.ts';
import { createInlineTransport, INLINE_MAX_DAYS } from '#lib/worker/inline.ts';
import type { Envelope, Reply, Req, Res, SlotKey } from '#lib/worker/protocol.ts';

const NOW = Date.UTC(2026, 11, 13, 10, 58);
const pribram: Observer = { kind: 'custom', bodyId: 'earth', latitudeDeg: 49.69, longitudeEastDeg: 14.01, datumId: 'wgs84', heightM: 0 };
const prague = { kind: 'civil', zoneId: 'Europe/Prague' } as const;

function scenario(over: Partial<Scenario> = {}): Scenario {
	const s = initialState(NOW, () => prague);
	const r = step(s, { type: 'set-observer', observer: pribram }, () => prague);
	if (!r.ok) throw new Error(r.error);
	return { ...r.state.scenario, ...over };
}
const rowsReq = (revision: number, days: number, fromDate = '2026-12-01'): Req => ({ revision, group: 'rows', scenario: scenario(), range: { fromDate, days }, rowClock: prague });
const snapReq = (revision: number, over: Partial<Scenario> = {}): Req => ({ revision, group: 'snapshot', scenario: scenario(over) });
const ok = (res: Res) => {
	if ('error' in res) throw new Error(`${res.error.code}: ${res.error.message}`);
	return res.bundle;
};
async function collect(gen: AsyncGenerator<Res>): Promise<Res[]> {
	const out: Res[] = [];
	for await (const r of gen) out.push(r);
	return out;
}
const WORKER: StreamOptions = { unitDays: 30, chunkDays: 30 };

/** A transport the test drives by hand: it records what was posted and replies only when told. */
function manual() {
	const posted: Envelope[] = [];
	let reply: (r: Reply) => void = () => {};
	let failure: (m: string) => void = () => {};
	const transport: Transport = { post: (e) => void posted.push(e), onReply: (cb) => { reply = cb; }, onFailure: (cb) => { failure = cb; } };
	const answer = (env: Envelope, res: Partial<Res> & { partial?: true } = {}) =>
		reply({ id: env.id, slot: env.slot, res: { revision: env.req.revision, group: env.req.group, error: { code: 'x', message: 'x' }, ...res } as Res });
	return { transport, posted, answer, fail: (m: string) => failure(m), replyRaw: (r: Reply) => reply(r) };
}
const SLOT: SlotKey = 'rows:main';

describe('coordinator queueing', () => {
	it('replaces_a_request_that_has_not_started_so_only_the_first_and_the_newest_ever_run', () => {
		const m = manual();
		const c = createCoordinator(m.transport);
		const got: [SlotKey, Res][] = [];
		c.onResult((s, r) => got.push([s, r]));
		c.request(SLOT, rowsReq(1, 7));
		c.request(SLOT, rowsReq(2, 7));
		c.request(SLOT, rowsReq(3, 7));
		expect(m.posted.map((e) => e.req.revision)).toEqual([1]);
		expect(c.latestRevision(SLOT)).toBe(3);
		m.answer(m.posted[0]); // revision 1 is now older than the newest request: dropped
		expect(got).toEqual([]);
		expect(m.posted.map((e) => e.req.revision)).toEqual([1, 3]); // revision 2 never ran
		m.answer(m.posted[1]);
		expect(got.map(([, r]) => r.revision)).toEqual([3]);
	});

	it('drops_late_and_repeated_replies_and_requests_older_than_the_newest', () => {
		const m = manual();
		const c = createCoordinator(m.transport);
		const got: Res[] = [];
		c.onResult((_, r) => got.push(r));
		c.request(SLOT, rowsReq(5, 7));
		const first = m.posted[0];
		m.answer(first);
		expect(got.map((r) => r.revision)).toEqual([5]);
		m.answer(first); // the same reply again, after its request finished
		m.replyRaw({ id: 999, slot: SLOT, res: { revision: 9, group: 'rows', error: { code: 'x', message: 'x' } } }); // an id nobody sent
		c.request(SLOT, rowsReq(4, 7)); // older than revision 5
		expect(got).toHaveLength(1);
		expect(m.posted).toHaveLength(1);
		expect(c.latestRevision(SLOT)).toBe(5);
	});

	it('delivers_partial_results_of_the_current_revision_and_frees_the_slot_only_at_the_final_one', () => {
		const m = manual();
		const c = createCoordinator(m.transport);
		const got: Res[] = [];
		c.onResult((_, r) => got.push(r));
		c.request(SLOT, rowsReq(1, 70));
		c.request(SLOT, rowsReq(2, 70));
		m.answer(m.posted[0], { partial: true }); // stale partial of revision 1: dropped, and the slot stays busy
		expect(got).toEqual([]);
		expect(m.posted).toHaveLength(1);
		m.answer(m.posted[0]); // its final: slot freed, revision 2 starts
		expect(m.posted.map((e) => e.req.revision)).toEqual([1, 2]);
		m.answer(m.posted[1], { partial: true });
		expect(got).toHaveLength(1);
		expect(m.posted).toHaveLength(2);
		m.answer(m.posted[1]);
		expect(got).toHaveLength(2);
	});

	it('runs_the_slots_independently_with_one_running_request_in_each', () => {
		const m = manual();
		const c = createCoordinator(m.transport);
		c.request('rows:main', rowsReq(1, 7));
		c.request('rows:compare-1', rowsReq(1, 7));
		c.request('snapshot:main', snapReq(1));
		expect(m.posted.map((e) => e.slot)).toEqual(['rows:main', 'rows:compare-1', 'snapshot:main']);
	});

	it('reports_a_failed_worker_as_an_error_result_and_accepts_new_requests_afterwards', () => {
		const m = manual();
		const c = createCoordinator(m.transport);
		const got: Res[] = [];
		c.onResult((_, r) => got.push(r));
		c.request(SLOT, rowsReq(1, 7));
		c.request(SLOT, rowsReq(2, 7));
		m.fail('boom');
		expect(got).toHaveLength(1);
		const failed = got[0] as { revision: number; error: { code: string; message: string } };
		expect(failed.error).toEqual({ code: 'worker-failed', message: 'boom' });
		expect(failed.revision).toBe(1);
		c.request(SLOT, rowsReq(3, 7));
		expect(m.posted.map((e) => e.req.revision)).toEqual([1, 3]);
	});
});

describe('atomic swap across slots', () => {
	const A: SlotKey = 'rows:main';
	const B: SlotKey = 'rows:compare-1';
	const res = (revision: number, extra: Record<string, unknown> = {}): Res => ({ revision, group: 'rows', error: { code: 'x', message: 'x' }, ...extra }) as Res;

	it('keeps_the_old_figures_until_every_visible_slot_has_the_new_revision', () => {
		const swap = createResultSwap([A, B]);
		swap.noteRequest(4);
		swap.accept(A, res(4));
		swap.accept(B, res(4));
		expect(swap.shownRevision).toBe(4);
		expect(swap.updating).toBe(false);

		swap.noteRequest(5);
		expect(swap.updating).toBe(true);
		swap.accept(A, res(5));
		expect(swap.shownRevision).toBe(4);
		expect([...swap.shown.values()].every((r) => r.revision === 4)).toBe(true);
		swap.accept(B, res(5));
		expect(swap.shownRevision).toBe(5);
		expect([...swap.shown.values()].every((r) => r.revision === 5)).toBe(true);
		expect(swap.updating).toBe(false);
	});

	it('skips_a_revision_that_a_newer_one_overtook_and_ignores_old_partial_and_hidden_slot_results', () => {
		const swap = createResultSwap([A, B]);
		swap.accept(A, res(6));
		swap.accept(A, res(7));
		swap.accept(B, res(7));
		expect(swap.shownRevision).toBe(7);
		swap.accept(B, res(6)); // late, older than what is shown
		swap.accept(A, res(8, { partial: true })); // a partial never counts
		swap.accept('rows:compare-2', res(8)); // not a visible slot
		swap.accept(B, res(8));
		expect(swap.shownRevision).toBe(7);
	});

	it('counts_an_error_result_as_finished_so_a_failure_does_not_freeze_the_view', () => {
		const swap = createResultSwap([A, B]);
		swap.accept(A, res(1));
		swap.accept(B, { revision: 1, group: 'rows', error: { code: 'unknown-observer', message: 'no' } });
		expect(swap.shownRevision).toBe(1);
		expect('error' in (swap.shown.get(B) as Res)).toBe(true);
	});
});

describe('the answers behind a request', () => {
	it('gives_a_snapshot_with_the_sun_position_the_local_phase_the_shadow_and_the_clock_readouts', async () => {
		const ctx = createContext();
		const [res] = await collect(computeStream(ctx, snapReq(7), WORKER));
		const b = ok(res);
		const direct = sunAltAz(ctx.provider, { latitudeDeg: 49.69, longitudeEastDeg: 14.01 }, NOW);
		expect(b.inputRevision).toBe(7);
		expect(b.snapshot?.altitudeDeg).toBeCloseTo(direct.altitudeDeg, 9);
		expect(b.snapshot?.band).toBe('daylight');
		expect(b.snapshot?.shadowPerMetre.status).toBe('ok');
		expect(b.snapshot?.clocks.map((c) => c.clock)).toEqual(['civil', 'fixed-offset', 'earth-utc', 'local-mean-solar', 'apparent-solar']);
		const civil = b.snapshot?.clocks[0];
		expect(civil?.zoneId).toBe('Europe/Prague');
		expect(civil?.utcOffsetMin).toBe(60);
		expect(new Date(civil?.localMs as number).getUTCHours()).toBe(11);
		expect(b.snapshot?.clocks[3].utcOffsetMin).toBeCloseTo(14.01 * 4, 9);
		expect(b.coverage.fromMs).toBeLessThan(NOW);
		expect(b.provenance.length).toBeGreaterThan(2);
		expect(b.scenarioFingerprint).toMatch(/^[0-9a-f]{64}$/);
	});

	it('gives_equal_scenarios_one_fingerprint_whatever_the_key_order_and_different_scenarios_another', async () => {
		const s = scenario();
		const reverseKeys = (x: unknown): unknown =>
			Array.isArray(x) ? x.map(reverseKeys) : x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).reverse().map(([k, v]) => [k, reverseKeys(v)])) : x;
		const reordered = reverseKeys(s) as Scenario;
		expect(Object.keys(reordered)).not.toEqual(Object.keys(s)); // the order really changed
		expect(JSON.stringify(reordered)).not.toBe(JSON.stringify(s));
		expect(await fingerprintOf(s)).toBe(await fingerprintOf(reordered));
		expect(await fingerprintOf(s)).not.toBe(await fingerprintOf({ ...s, instantUtcMs: s.instantUtcMs + 1 }));
	});

	it('gives_the_worker_and_the_fallback_the_same_rows_and_the_same_as_the_row_builder', async () => {
		const ctxA = createContext();
		const ctxB = createContext();
		const req = rowsReq(1, 40);
		const worker = await collect(computeStream(ctxA, req, WORKER));
		const inline = await collect(computeStream(ctxB, req, { unitDays: 1, chunkDays: 30, yieldEveryMs: 4 }));
		const direct = buildRows(ctxA.provider, { latitudeDeg: 49.69, longitudeEastDeg: 14.01 }, prague, '2026-12-01', 40);
		expect(ok(worker[worker.length - 1]).rows).toEqual(direct);
		expect(ok(inline[inline.length - 1]).rows).toEqual(direct);
	});

	it('posts_a_70_day_range_as_two_30_day_partial_results_and_a_final_one_with_all_rows', async () => {
		const out = await collect(computeStream(createContext(), rowsReq(3, 70), WORKER));
		expect(out).toHaveLength(3);
		expect(out.map((r) => ('partial' in r ? true : false))).toEqual([true, true, false]);
		expect(out.map((r) => ok(r).rowsRange)).toEqual([
			{ fromDate: '2026-12-01', days: 30 },
			{ fromDate: '2026-12-31', days: 30 },
			{ fromDate: '2026-12-01', days: 70 }
		]);
		expect(out.map((r) => r.revision)).toEqual([3, 3, 3]);
		const all = ok(out[2]).rows!;
		expect(all).toHaveLength(70);
		expect(ok(out[1]).rows).toEqual(all.slice(30, 60)); // a chunk carries its real deltas, not null at its first row
		expect(all[30].deltaDaylightS).not.toBeNull();
	});

	it('reuses_finished_rows_for_the_same_observer_clock_date_and_variant', async () => {
		const ctx = createContext();
		let calls = 0;
		const real = ctx.provider;
		ctx.provider = { ...real, sun: (t) => { calls++; return real.sun(t); } };
		await collect(computeStream(ctx, rowsReq(1, 10), WORKER));
		const first = calls;
		expect(first).toBeGreaterThan(0);
		await collect(computeStream(ctx, rowsReq(2, 10), { unitDays: 1, chunkDays: 30 }));
		expect(calls).toBe(first); // every row came from the memo
		await collect(computeStream(ctx, rowsReq(3, 10, '2026-12-06'), WORKER));
		expect(calls).toBeGreaterThan(first); // five new dates were computed
	});

	it('answers_annual_and_analemma_requests_with_the_selected_day_and_the_comparison_places', async () => {
		const ctx = createContext();
		const one = async (req: Req) => ok((await collect(computeStream(ctx, req, WORKER)))[0]);
		const { annual } = await one({ ...snapReq(1), group: 'annual', rowClock: prague, compare: [{ kind: 'preset', siteId: 'norway-tromso' }] });
		expect(annual?.curves.civil).toHaveLength(365);
		expect(annual?.sites.map((s) => s.observer.kind === 'preset' && s.observer.siteId)).toEqual(['equator', 'meridian-15e', 'cheb', 'pribram', 'ostrava', 'greenwich', 'norway-tromso']);
		expect(annual?.noon?.transitMs).toBeDefined();
		const { analemma } = await one({ ...snapReq(2), group: 'analemma' });
		expect(analemma?.selectedDate).toBe(new Date(NOW).toISOString().slice(0, 10));
		expect(analemma?.samples).toHaveLength(365);
	});

	it('runs_every_figure_on_the_teaching_model_the_scenario_names', async () => {
		const [res] = await collect(computeStream(createContext(), snapReq(1, { physics: { kind: 'real', bodyId: 'earth', profileId: 'earth-2000-2050', variant: 'circular-zero-tilt' } }), WORKER));
		expect(ok(res).providerId).toBe('teaching-earth:circular-zero-tilt');
		expect(Math.abs(ok(res).snapshot?.equationOfTimeMin ?? 1)).toBeLessThan(1 / 60);
		expect(ok(res).snapshot?.declinationDeg).toBeCloseTo(0, 9);
	});

	it('answers_what_it_cannot_do_with_a_coded_error_and_never_a_guess', async () => {
		const ctx = createContext();
		const code = async (req: Req) => {
			const [res] = await collect(computeStream(ctx, req, WORKER));
			return 'error' in res ? res.error.code : 'no-error';
		};
		expect(await code({ ...snapReq(1), scenario: scenario({ observer: { kind: 'preset', siteId: 'atlantis' } }) })).toBe('unknown-observer');
		expect(await code({ ...snapReq(1), group: 'annual' })).toBe('invalid-request'); // no row clock
		expect(await code({ ...snapReq(1, { instantUtcMs: Date.UTC(2060, 0, 1) }), group: 'analemma' })).toBe('out-of-coverage');
		expect(await code(snapReq(1, { instantUtcMs: Date.UTC(2060, 0, 1) }))).toBe('out-of-coverage');
		expect(await code({ ...rowsReq(1, 7), range: undefined })).toBe('invalid-request');
		expect(await code(rowsReq(1, 0))).toBe('invalid-request');
		expect(await code(rowsReq(1, 367))).toBe('invalid-request');
		expect(await code(rowsReq(1, 7, '2026-02-30'))).toBe('invalid-request');
	});
});

describe('the main-thread fallback', () => {
	const run = (req: Req, slot: SlotKey = SLOT) =>
		new Promise<Res[]>((resolve) => {
			const c = createCoordinator(createInlineTransport());
			const seen: Res[] = [];
			c.onResult((_, r) => {
				seen.push(r);
				if (!('partial' in r && r.partial)) resolve(seen);
			});
			c.request(slot, req);
		});

	it('answers_through_the_coordinator_with_the_same_rows_as_the_row_builder', async () => {
		const out = await run(rowsReq(2, 35));
		expect(out).toHaveLength(2); // one 30-day partial, then the final
		const rows = ok(out[1]).rows!;
		expect(rows).toEqual(buildRows(createContext().provider, { latitudeDeg: 49.69, longitudeEastDeg: 14.01 }, prague, '2026-12-01', 35));
	});

	it('refuses_a_range_over_120_days_with_an_error_and_accepts_exactly_120', async () => {
		expect(INLINE_MAX_DAYS).toBe(120);
		const [refused] = await run(rowsReq(1, 121));
		expect('error' in refused && refused.error.code).toBe('range-too-large');
		const out = await run(rowsReq(2, 120));
		expect(ok(out[out.length - 1]).rows).toHaveLength(120);
	});

	it('answers_a_snapshot_and_keeps_the_page_responsive_by_yielding_between_slices', async () => {
		const [res] = await run(snapReq(9), 'snapshot:main');
		expect(ok(res).snapshot?.band).toBe('daylight');
		// A timer scheduled before a long request must fire before that request finishes: the work gives the loop a turn.
		let ticks = 0;
		const timer = setInterval(() => ticks++, 1);
		await run(rowsReq(10, 120));
		clearInterval(timer);
		expect(ticks).toBeGreaterThan(3);
	});
});
