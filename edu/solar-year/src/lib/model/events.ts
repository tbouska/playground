import horizon from '#lib/data/horizon.json';

export type ThresholdId = 'rise-set' | 'center-geometric' | 'civil' | 'nautical' | 'astronomical';
/** Degrees of the Sun's geometric center: -0.8333 (34' refraction + 16' radius, applied once), 0, -6, -12, -18. */
export const THRESHOLDS = horizon.thresholds as Record<ThresholdId, number>;

export type EventCategory = 'crossing' | 'touch' | 'upper-transit' | 'lower-transit' | 'max-altitude' | 'min-altitude';

export interface SolarEvent {
	id: string; // `${threshold|category}:${instantUtcMs}`
	category: EventCategory;
	threshold?: ThresholdId;
	instantUtcMs: number;
	uncertaintyMs?: number;
	altitudeResidualDeg?: number; // alt(event) - threshold, set for grazing and touch
	direction: 'ascending' | 'descending' | 'stationary' | 'undetermined';
	order: number;
	quality: 'ok' | 'grazing';
}

/** An extremum within this many degrees of a threshold is a touch, not a pair of crossings (about the 0.9 s UT1=UTC error). */
export const TOUCH_DEG = 0.005;
/** A crossing slower than this is grazing: its time is uncertain (REQ-002.5). */
export const GRAZING_RATE_DEG_PER_MIN = 0.05;
const RATE_PROBE_MS = 10_000;
const MS_PER_MIN = 60_000;

/** Brent's method on a bracket with f(a) and f(b) on opposite sides; returns x within tolMs. */
export function brent(f: (x: number) => number, a: number, b: number, tolMs: number): number {
	let fa = f(a);
	let fb = f(b);
	if (fa === 0) return a;
	if (fb === 0) return b;
	if (fa > 0 === fb > 0) throw new RangeError('brent: the bracket does not change sign');
	let c = a;
	let fc = fa;
	let d = b - a;
	let e = d;
	for (let i = 0; i < 200; i++) {
		if (fb > 0 === fc > 0) {
			c = a;
			fc = fa;
			d = b - a;
			e = d;
		}
		if (Math.abs(fc) < Math.abs(fb)) {
			a = b;
			b = c;
			c = a;
			fa = fb;
			fb = fc;
			fc = fa;
		}
		const tol1 = 2 * Number.EPSILON * Math.abs(b) + 0.5 * tolMs;
		const xm = 0.5 * (c - b);
		if (Math.abs(xm) <= tol1 || fb === 0) return b;
		if (Math.abs(e) >= tol1 && Math.abs(fa) > Math.abs(fb)) {
			const s = fb / fa;
			let p: number;
			let q: number;
			if (a === c) {
				p = 2 * xm * s;
				q = 1 - s;
			} else {
				const qq = fa / fc;
				const r = fb / fc;
				p = s * (2 * xm * qq * (qq - r) - (b - a) * (r - 1));
				q = (qq - 1) * (r - 1) * (s - 1);
			}
			if (p > 0) q = -q;
			p = Math.abs(p);
			if (2 * p < Math.min(3 * xm * q - Math.abs(tol1 * q), Math.abs(e * q))) {
				e = d;
				d = p / q;
			} else {
				d = xm;
				e = d;
			}
		} else {
			d = xm;
			e = d;
		}
		a = b;
		fa = fb;
		b += Math.abs(d) > tol1 ? d : xm > 0 ? tol1 : -tol1;
		fb = f(b);
	}
	return b;
}

/**
 * Roots of f in [startMs, endMs): sample every sampleMs (through the first sample at or past endMs), take each sign change
 * between neighbours as one root, refine by Brent to rootTolMs. A pair of roots closer than sampleMs is invisible here;
 * solveEvents finds those through extremum refinement. A discontinuity that flips sign is returned as a root: callers
 * with such a function check the residual (seasons.ts does).
 */
export function findRoot(f: (tMs: number) => number, startMs: number, endMs: number, sampleMs: number, rootTolMs: number): number[] {
	const roots: number[] = [];
	let tPrev = startMs;
	let vPrev = f(tPrev);
	while (tPrev < endMs) {
		const t = tPrev + sampleMs;
		const v = f(t);
		if (vPrev > 0 !== v > 0 || vPrev === 0) {
			const root = brent(f, tPrev, t, rootTolMs);
			if (root >= startMs && root < endMs && (roots.length === 0 || root - roots[roots.length - 1] > rootTolMs)) roots.push(root);
		}
		tPrev = t;
		vPrev = v;
	}
	return roots;
}

const GOLDEN = (Math.sqrt(5) - 1) / 2;

/** Golden-section search for the extremum of f on [a, b] (a single extremum inside): returns its time. */
export function extremum(f: (t: number) => number, a: number, b: number, tolMs: number, kind: 'max' | 'min'): number {
	const sign = kind === 'max' ? -1 : 1; // minimize sign * f
	let x1 = b - GOLDEN * (b - a);
	let x2 = a + GOLDEN * (b - a);
	let f1 = sign * f(x1);
	let f2 = sign * f(x2);
	while (b - a > tolMs) {
		if (f1 < f2) {
			b = x2;
			x2 = x1;
			f2 = f1;
			x1 = b - GOLDEN * (b - a);
			f1 = sign * f(x1);
		} else {
			a = x1;
			x1 = x2;
			f1 = f2;
			x2 = a + GOLDEN * (b - a);
			f2 = sign * f(x2);
		}
	}
	return (a + b) / 2;
}

interface Point {
	t: number;
	v: number;
	extremum?: 'max' | 'min';
}

/**
 * Crossings and touches of the Sun's altitude with each threshold in [startMs, endMs).
 * Rules: (1) sample at every sampleMs over the row padded by one sample at each end, so a tangency at a row edge is found, then
 * keep events in the half-open row. (2) A sign change between neighbouring breakpoints is one root, refined by Brent.
 * (3) A slope sign change over three samples is refined by golden-section and becomes a breakpoint; between breakpoints the
 * altitude is monotone, so a pair of roots narrower than sampleMs is found as two roots on either side of the extremum.
 * (4) An extremum within TOUCH_DEG of a threshold is one touch, never a pair. (5) A crossing slower than
 * GRAZING_RATE_DEG_PER_MIN is grazing; grazing crossings and touches carry the altitude residual and a time uncertainty from
 * the model error (horizon.json). (6) The topology string lists `${threshold}:${direction}` in time order.
 */
export function solveEvents(
	alt: (tMs: number) => number,
	startMs: number,
	endMs: number,
	thresholds: ThresholdId[],
	opts: { sampleMs?: number; rootTolMs?: number } = {}
): { events: SolarEvent[]; topology: string } {
	const sampleMs = opts.sampleMs ?? 600_000;
	const rootTolMs = opts.rootTolMs ?? 100;
	const modelErrorDeg = horizon.modelErrorDeg;

	// Samples through the first one at or past endMs + sampleMs.
	const samples: Point[] = [];
	for (let t = startMs - sampleMs; ; t += sampleMs) {
		samples.push({ t, v: alt(t) });
		if (t >= endMs + sampleMs) break;
	}

	// Breakpoints: samples plus the refined extremum of every slope sign change.
	const points: Point[] = [];
	for (let i = 0; i < samples.length; i++) {
		points.push(samples[i]);
		const prev = samples[i - 1];
		const next = samples[i + 1];
		if (!prev || !next) continue;
		const up = samples[i].v - prev.v;
		const down = next.v - samples[i].v;
		if (up * down < 0) {
			const kind = up > 0 ? 'max' : 'min';
			const t = extremum(alt, prev.t, next.t, rootTolMs, kind);
			points.push({ t, v: alt(t), extremum: kind });
		}
	}
	points.sort((x, y) => x.t - y.t);

	const raw: Omit<SolarEvent, 'id' | 'order'>[] = [];
	for (const id of thresholds) {
		const thr = THRESHOLDS[id];
		const g = (t: number) => alt(t) - thr;
		const touchSegments = new Set<number>(); // segment k joins points[k] and points[k + 1]

		points.forEach((p, k) => {
			if (!p.extremum || Math.abs(p.v - thr) >= TOUCH_DEG) return;
			// The altitude is monotone on each side of an extremum up to the next one. A root on those pieces lies within the
			// touch band of the extremum, so it belongs to the touch: skip every segment of both pieces, not only the two nearest.
			for (let s = k - 1; s >= 0; s--) {
				touchSegments.add(s);
				if (points[s].extremum) break;
			}
			for (let s = k; s + 1 < points.length; s++) {
				touchSegments.add(s);
				if (points[s + 1].extremum) break;
			}
			const curvature = Math.abs(alt(p.t + RATE_PROBE_MS) - 2 * p.v + alt(p.t - RATE_PROBE_MS)) / (RATE_PROBE_MS / MS_PER_MIN) ** 2; // deg/min^2
			raw.push({
				category: 'touch', threshold: id, instantUtcMs: p.t, direction: 'stationary', quality: 'grazing',
				altitudeResidualDeg: p.v - thr,
				// The rate is zero at a tangent, so the time error comes from the curvature: the altitude stays within the model error for sqrt(2 e / |alt''|).
				uncertaintyMs: curvature > 0 ? Math.sqrt((2 * modelErrorDeg) / curvature) * MS_PER_MIN : Infinity
			});
		});

		const crossings: typeof raw = [];
		for (let k = 0; k + 1 < points.length; k++) {
			if (touchSegments.has(k)) continue;
			const a = points[k];
			const b = points[k + 1];
			const va = a.v - thr;
			const vb = b.v - thr;
			if (va > 0 === vb > 0 && va !== 0) continue;
			const t = brent(g, a.t, b.t, rootTolMs);
			// A root exactly on a breakpoint would be found by both neighbouring segments: keep one.
			const last = crossings[crossings.length - 1];
			if (last && Math.abs(last.instantUtcMs - t) < rootTolMs) continue;
			const rate = Math.abs(alt(t + RATE_PROBE_MS) - alt(t - RATE_PROBE_MS)) / ((2 * RATE_PROBE_MS) / MS_PER_MIN); // deg/min
			const grazing = rate < GRAZING_RATE_DEG_PER_MIN;
			crossings.push({
				category: 'crossing', threshold: id, instantUtcMs: t,
				direction: vb > va ? 'ascending' : 'descending',
				quality: grazing ? 'grazing' : 'ok',
				...(grazing ? { altitudeResidualDeg: g(t), uncertaintyMs: modelErrorDeg / (rate / MS_PER_MIN) } : {})
			});
		}
		raw.push(...crossings);
	}

	const events: SolarEvent[] = raw
		.filter((e) => e.instantUtcMs >= startMs && e.instantUtcMs < endMs)
		.sort((x, y) => x.instantUtcMs - y.instantUtcMs)
		.map((e, order) => ({ ...e, id: `${e.threshold ?? e.category}:${Math.round(e.instantUtcMs)}`, order }));
	const topology = events.map((e) => `${e.threshold}:${e.direction}`).join(',');
	return { events, topology };
}
