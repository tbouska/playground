import { dateAfter, offsetMinutes } from '#lib/clock/civil.ts';
import { coverageStatus, presetSite } from '#lib/model/coverage.ts';
import { shadow, sunAltAz, type ObserverPoint } from '#lib/model/geometry.ts';
import { equationOfTimeMin } from '#lib/model/noon.ts';
import { bandOf, buildRows, withDeltas, type DayRow } from '#lib/model/rows.ts';
import { createEarthProvider, type SunProvider } from '#lib/provider/earth.ts';
import { isDateString, MAX_DAYS, type Observer } from '#lib/scenario/types.ts';
import { DATA_VERSION, MODEL_VERSION } from '#lib/version.ts';
import type { ClockReadout, Req, ResultBundle, Res, Snapshot } from '#lib/worker/protocol.ts';

/**
 * The work behind every request, shared by the worker and the main-thread fallback, so both give the same answer.
 * `resolveObserver` turns a preset or custom observer into a point, or null for an unknown preset.
 */
export interface ComputeContext {
	provider: SunProvider;
	resolveObserver(o: Observer): ObserverPoint | null;
	/** Finished rows without their deltas, by observer, row clock, date and variant. */
	rowMemo: Map<string, DayRow>;
}

export function createContext(overrides: Partial<ComputeContext> = {}): ComputeContext {
	return {
		provider: createEarthProvider(),
		resolveObserver: (o) => {
			const p = o.kind === 'custom' ? o : presetSite(o.siteId);
			return p ? { latitudeDeg: p.latitudeDeg, longitudeEastDeg: p.longitudeEastDeg, ...(p.poleMeridianEastDeg !== undefined ? { poleMeridianEastDeg: p.poleMeridianEastDeg } : {}) } : null;
		},
		rowMemo: new Map(),
		...overrides
	};
}

export interface StreamOptions {
	/** Days built by one call of the row builder. The worker uses 30, the main-thread fallback 1. */
	unitDays: number;
	/** Days per partial result (REQ-001: a year is posted as 30-day chunks). */
	chunkDays: number;
	/** When set, give the event loop a turn after this many milliseconds of work. */
	yieldEveryMs?: number;
}

const MEMO_LIMIT = 4000;
const err = (req: Req, code: string, message: string): Res => ({ revision: req.revision, group: req.group, error: { code, message } });

/** Canonical JSON: object keys in sorted order, so equal scenarios give equal text. */
export function canonicalJson(x: unknown): string {
	if (Array.isArray(x)) return `[${x.map(canonicalJson).join(',')}]`;
	if (x && typeof x === 'object') {
		const o = x as Record<string, unknown>;
		return `{${Object.keys(o).filter((k) => o[k] !== undefined).sort().map((k) => `${JSON.stringify(k)}:${canonicalJson(o[k])}`).join(',')}}`;
	}
	return JSON.stringify(x);
}

export async function fingerprintOf(x: unknown): Promise<string> {
	const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(canonicalJson(x)));
	return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function bundleOf(ctx: ComputeContext, req: Req, parts: Partial<ResultBundle>): Promise<ResultBundle> {
	return {
		inputRevision: req.revision,
		scenarioFingerprint: await fingerprintOf(req.scenario),
		providerId: ctx.provider.id,
		modelVersion: MODEL_VERSION,
		dataVersion: DATA_VERSION,
		coverage: ctx.provider.coverage,
		provenance: [`provider ${ctx.provider.id}`, `model ${MODEL_VERSION}`, `data ${DATA_VERSION}`, `profile ${req.scenario.physics.profileId}`],
		...parts
	};
}

function snapshotOf(ctx: ComputeContext, req: Req, point: ObserverPoint): Snapshot {
	const t = req.scenario.instantUtcMs;
	const aa = sunAltAz(ctx.provider, point, t);
	const e = equationOfTimeMin(ctx.provider, t);
	const at = (clock: ClockReadout['clock'], utcOffsetMin: number, zoneId?: string): ClockReadout => ({
		clock, utcOffsetMin, localMs: t + utcOffsetMin * 60_000, ...(zoneId ? { zoneId } : {})
	});
	const c = req.scenario.clock;
	const clocks: ClockReadout[] = [];
	if (c.kind === 'civil') clocks.push(at('civil', offsetMinutes(c.zoneId, t), c.zoneId));
	if (c.kind === 'fixed-offset') clocks.push(at('fixed-offset', c.offsetMinutes));
	clocks.push(at('earth-utc', 0));
	// Local mean solar time is UT shifted by 4 minutes per degree of longitude; apparent adds the equation of time.
	clocks.push(at('local-mean-solar', point.longitudeEastDeg * 4));
	clocks.push(at('apparent-solar', point.longitudeEastDeg * 4 + e));
	return {
		altitudeDeg: aa.altitudeDeg, azimuthDeg: aa.azimuthDeg, hourAngleHours: aa.hourAngleHours, declinationDeg: aa.declinationDeg,
		band: bandOf(aa.altitudeDeg), shadowPerMetre: shadow(aa.altitudeDeg, aa.azimuthDeg, 1), equationOfTimeMin: e, clocks
	};
}

const memoKey = (o: Observer, clockKey: string, date: string, variant: string) => `${JSON.stringify(o)}|${clockKey}|${date}|${variant}`;
const tick = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

/**
 * Answers one request as a stream: zero or more partial results, then one final result (or one error). Revisions are echoed
 * unchanged. A request that cannot be answered gives an error result with a code, never a throw and never a guess.
 */
export async function* computeStream(ctx: ComputeContext, req: Req, opts: StreamOptions): AsyncGenerator<Res> {
	const variant = req.scenario.physics.variant;
	if (variant !== 'real') return void (yield err(req, 'variant-unavailable', `the ${variant} teaching model is not available yet`));
	const point = ctx.resolveObserver(req.scenario.observer);
	if (!point) return void (yield err(req, 'unknown-observer', 'the observer is not a known place'));

	try {
		if (req.group === 'snapshot') {
			if (coverageStatus(req.scenario.instantUtcMs, ctx.provider.coverage).status !== 'ok') return void (yield err(req, 'out-of-coverage', 'the instant is outside the covered years'));
			return void (yield { revision: req.revision, group: req.group, bundle: await bundleOf(ctx, req, { snapshot: snapshotOf(ctx, req, point) }) });
		}
		if (req.group !== 'rows') return void (yield err(req, 'group-unavailable', `the ${req.group} group is not available yet`));

		const { range, rowClock } = req;
		if (!range || !rowClock) return void (yield err(req, 'invalid-request', 'a rows request needs a range and a row clock'));
		if (!isDateString(range.fromDate) || !Number.isInteger(range.days) || range.days < 1 || range.days > MAX_DAYS) {
			return void (yield err(req, 'invalid-request', `the range needs a real date and 1 to ${MAX_DAYS} days`));
		}

		const clockKey = JSON.stringify(rowClock);
		const all: DayRow[] = [];
		let sliceStart = performance.now();
		for (let offset = 0; offset < range.days; offset += opts.chunkDays) {
			const n = Math.min(opts.chunkDays, range.days - offset);
			for (let u = 0; u < n; u += opts.unitDays) {
				const m = Math.min(opts.unitDays, n - u);
				const from = dateAfter(range.fromDate, offset + u).label;
				const keys = Array.from({ length: m }, (_, k) => memoKey(req.scenario.observer, clockKey, dateAfter(from, k).label, variant));
				let rows = keys.map((k) => ctx.rowMemo.get(k));
				if (rows.some((r) => r === undefined)) {
					rows = buildRows(ctx.provider, point, rowClock, from, m);
					if (ctx.rowMemo.size > MEMO_LIMIT) ctx.rowMemo.clear();
					rows.forEach((r, k) => ctx.rowMemo.set(keys[k], r as DayRow));
				}
				all.push(...(rows as DayRow[]));
				if (opts.yieldEveryMs !== undefined && performance.now() - sliceStart >= opts.yieldEveryMs) {
					await tick();
					sliceStart = performance.now();
				}
			}
			if (offset + n < range.days) {
				const chunk = withDeltas(all).slice(offset, offset + n);
				yield { revision: req.revision, group: req.group, partial: true, bundle: await bundleOf(ctx, req, { rows: chunk, rowsRange: { fromDate: dateAfter(range.fromDate, offset).label, days: n } }) };
			}
		}
		yield { revision: req.revision, group: req.group, bundle: await bundleOf(ctx, req, { rows: withDeltas(all), rowsRange: range, rowClock }) };
	} catch (e) {
		yield err(req, 'computation-failed', e instanceof Error ? e.message : String(e));
	}
}
