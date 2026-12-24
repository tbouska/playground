import { dateAfter, dayBoundaries, offsetMinutes, standardOffsetMinutes, type RowClock } from '#lib/clock/civil.ts';
import { coverageStatus, presetSite } from '#lib/model/coverage.ts';
import { shadow, sunAltAz, type ObserverPoint } from '#lib/model/geometry.ts';
import { analemmaSamples } from '#lib/model/analemma.ts';
import { annualNoonCurve, equationOfTimeMin, noonWithin, standardClock } from '#lib/model/noon.ts';
import { bandOf, buildRows, withDeltas, type DayRow } from '#lib/model/rows.ts';
import { teachingProvider } from '#lib/model/teaching.ts';
import { createEarthProvider, type SunProvider } from '#lib/provider/earth.ts';
import { isDateString, MAX_DAYS, type Observer } from '#lib/scenario/types.ts';
import { toMinute } from '#lib/scenario/selection.ts';
import { DATA_VERSION, MODEL_VERSION } from '#lib/version.ts';
import type { AnalemmaData, AnnualData, ClockReadout, Req, ResultBundle, Res, Snapshot } from '#lib/worker/protocol.ts';

/**
 * The work behind every request, shared by the worker and the main-thread fallback, so both give the same answer.
 * `resolveObserver` turns a preset or custom observer into a point, or null for an unknown preset.
 */
export interface ComputeContext {
	provider: SunProvider;
	resolveObserver(o: Observer): ObserverPoint | null;
	/** Finished rows without their deltas, by observer, row clock, date and variant. */
	rowMemo: Map<string, DayRow>;
	/** Year-long series, which do not change while the learner moves within a year. */
	yearMemo: Map<string, unknown>;
}

export function createContext(overrides: Partial<ComputeContext> = {}): ComputeContext {
	return {
		provider: createEarthProvider(),
		resolveObserver: (o) => {
			const p = o.kind === 'custom' ? o : presetSite(o.siteId);
			return p ? { latitudeDeg: p.latitudeDeg, longitudeEastDeg: p.longitudeEastDeg, ...(p.poleMeridianEastDeg !== undefined ? { poleMeridianEastDeg: p.poleMeridianEastDeg } : {}) } : null;
		},
		rowMemo: new Map(),
		yearMemo: new Map(),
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
const YEAR_MEMO_LIMIT = 16;
const COMPARISON_CITIES = ['equator', 'meridian-15e', 'cheb', 'pribram', 'ostrava', 'greenwich'];
const MEAN_SOLAR_HOUR = 12;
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

async function bundleOf(ctx: ComputeContext, provider: SunProvider, req: Req, parts: Partial<ResultBundle>): Promise<ResultBundle> {
	return {
		inputRevision: req.revision,
		scenarioFingerprint: await fingerprintOf(req.scenario),
		providerId: provider.id,
		modelVersion: MODEL_VERSION,
		dataVersion: DATA_VERSION,
		coverage: provider.coverage,
		provenance: [`provider ${provider.id}`, `model ${MODEL_VERSION}`, `data ${DATA_VERSION}`, `profile ${req.scenario.physics.profileId}`],
		...parts
	};
}

function snapshotOf(provider: SunProvider, req: Req, point: ObserverPoint): Snapshot {
	const t = req.scenario.instantUtcMs;
	const aa = sunAltAz(provider, point, t);
	const e = equationOfTimeMin(provider, t);
	const at = (clock: ClockReadout['clock'], utcOffsetMin: number, zoneId?: string): ClockReadout => ({
		clock, utcOffsetMin, localMs: t + utcOffsetMin * 60_000, ...(zoneId ? { zoneId } : {})
	});
	const c = req.scenario.clock;
	const clocks: ClockReadout[] = [];
	// A solar or universal display clock still has the place's own civil and fixed-offset readings (REQ-005.1).
	const o = req.scenario.observer;
	const home = o.kind === 'preset' ? presetSite(o.siteId)?.clock : undefined;
	const zone = c.kind === 'civil' ? c.zoneId : home?.kind === 'civil' ? home.zoneId : undefined;
	const fixed =
		c.kind === 'fixed-offset' ? c.offsetMinutes
		: zone ? standardOffsetMinutes(zone, new Date(t).getUTCFullYear())
		: home?.kind === 'fixed-offset' ? home.offsetMinutes
		: undefined;
	if (zone) clocks.push(at('civil', offsetMinutes(zone, t), zone));
	if (fixed !== undefined) clocks.push(at('fixed-offset', fixed));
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
function rowOn(ctx: ComputeContext, provider: SunProvider, observer: Observer, point: ObserverPoint, clock: RowClock, date: string, variant: string): DayRow {
	const key = memoKey(observer, JSON.stringify(clock), date, variant);
	let row = ctx.rowMemo.get(key);
	if (!row) {
		if (ctx.rowMemo.size > MEMO_LIMIT) ctx.rowMemo.clear();
		ctx.rowMemo.set(key, (row = buildRows(provider, point, clock, date, 1)[0]));
	}
	return row;
}

function yearly<T>(ctx: ComputeContext, key: string, make: () => T): T {
	let found = ctx.yearMemo.get(key) as T | undefined;
	if (found === undefined) {
		if (ctx.yearMemo.size >= YEAR_MEMO_LIMIT) ctx.yearMemo.clear();
		ctx.yearMemo.set(key, (found = make()));
	}
	return found;
}

const covered = (provider: SunProvider, year: number) =>
	year >= new Date(provider.coverage.fromMs).getUTCFullYear() && year < new Date(provider.coverage.toMs).getUTCFullYear();

/** Null when the year of the selection is outside the covered years. */
function annualOf(ctx: ComputeContext, provider: SunProvider, req: Req, point: ObserverPoint, rowClock: RowClock): AnnualData | null {
	const t = req.scenario.instantUtcMs;
	const offset = rowClock.kind === 'civil' ? offsetMinutes(rowClock.zoneId, t) : rowClock.kind === 'fixed-offset' ? rowClock.offsetMinutes : 0;
	const date = new Date(toMinute(t + offset * 60_000)).toISOString().slice(0, 10);
	const year = Number(date.slice(0, 4));
	if (!covered(provider, year)) return null;
	const { variant } = req.scenario.physics;
	const curves = yearly(ctx, `noon|${JSON.stringify([req.scenario.observer, rowClock, year, variant])}`, () => ({
		civil: annualNoonCurve(provider, point, rowClock, year),
		standard: annualNoonCurve(provider, point, standardClock(rowClock, year), year),
		meanSolar: annualNoonCurve(provider, point, { kind: 'local-mean-solar' }, year)
	}));
	const [{ startMs, endMs }] = dayBoundaries(rowClock, date, 1);
	const places: Observer[] = [...COMPARISON_CITIES.map((siteId): Observer => ({ kind: 'preset', siteId })), ...(req.compare ?? [])];
	const sites = places.flatMap((observer) => {
		const at = ctx.resolveObserver(observer);
		return at ? [{ observer, row: rowOn(ctx, provider, observer, at, rowClock, date, variant) }] : [];
	});
	return { year, date, noon: endMs === null ? null : noonWithin(provider, point, startMs, endMs), curves, sites };
}

function analemmaOf(ctx: ComputeContext, provider: SunProvider, req: Req, point: ObserverPoint): AnalemmaData | null {
	const meanSolar = req.scenario.instantUtcMs + point.longitudeEastDeg * 240_000;
	const selectedDate = new Date(meanSolar).toISOString().slice(0, 10);
	const year = Number(selectedDate.slice(0, 4));
	if (!covered(provider, year)) return null;
	const samples = yearly(ctx, `analemma|${JSON.stringify([req.scenario.observer, year, req.scenario.physics.variant])}`, () =>
		analemmaSamples(provider, point, year, MEAN_SOLAR_HOUR)
	);
	const differenceMin = Math.round((meanSolar - Date.parse(selectedDate)) / 60_000) - MEAN_SOLAR_HOUR * 60;
	return { year, meanSolarHour: MEAN_SOLAR_HOUR, samples, selectedDate, differenceMin };
}

const tick = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

/**
 * Answers one request as a stream: zero or more partial results, then one final result (or one error). Revisions are echoed
 * unchanged. A request that cannot be answered gives an error result with a code, never a throw and never a guess.
 */
export async function* computeStream(ctx: ComputeContext, req: Req, opts: StreamOptions): AsyncGenerator<Res> {
	const variant = req.scenario.physics.variant;
	const point = ctx.resolveObserver(req.scenario.observer);
	if (!point) return void (yield err(req, 'unknown-observer', 'the observer is not a known place'));

	try {
		const provider = variant === 'real' ? ctx.provider : teachingProvider(variant);
		if (req.group !== 'rows') {
			const outside = () => err(req, 'out-of-coverage', 'the instant is outside the covered years');
			if (coverageStatus(req.scenario.instantUtcMs, provider.coverage).status !== 'ok') return void (yield outside());
			let parts: Partial<ResultBundle>;
			if (req.group === 'snapshot') parts = { snapshot: snapshotOf(provider, req, point) };
			else if (req.group === 'analemma') {
				const analemma = analemmaOf(ctx, provider, req, point);
				if (!analemma) return void (yield outside());
				parts = { analemma };
			} else {
				if (!req.rowClock) return void (yield err(req, 'invalid-request', 'an annual request needs a row clock'));
				const annual = annualOf(ctx, provider, req, point, req.rowClock);
				if (!annual) return void (yield outside());
				parts = { annual, rowClock: req.rowClock };
			}
			return void (yield { revision: req.revision, group: req.group, bundle: await bundleOf(ctx, provider, req, parts) });
		}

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
					rows = buildRows(provider, point, rowClock, from, m);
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
				yield { revision: req.revision, group: req.group, partial: true, bundle: await bundleOf(ctx, provider, req, { rows: chunk, rowsRange: { fromDate: dateAfter(range.fromDate, offset).label, days: n } }) };
			}
		}
		yield { revision: req.revision, group: req.group, bundle: await bundleOf(ctx, provider, req, { rows: withDeltas(all), rowsRange: range, rowClock }) };
	} catch (e) {
		yield err(req, 'computation-failed', e instanceof Error ? e.message : String(e));
	}
}
