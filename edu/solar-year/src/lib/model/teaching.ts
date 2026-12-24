// Teaching Earths (REQ-007): the same mean Sun, with the orbit's shape and the axis tilt switched off one at a time.
import { createEarthProvider, type SunProvider } from '#lib/provider/earth.ts';
import type { EarthVariant } from '#lib/scenario/types.ts';

export type { EarthVariant };

const RAD = Math.PI / 180;
const J2000_MS = Date.UTC(2000, 0, 1, 12);
const MS_PER_DAY = 86_400_000;
const wrap = (x: number, n: number) => ((x % n) + n) % n;

const ECCENTRICITY = 0.016709;
const OBLIQUITY_DEG = 23.4393;

/** 'real' is the real provider; the other three are teaching models and are never to be labeled real. */
export function teachingProvider(v: EarthVariant): SunProvider {
	const real = createEarthProvider();
	if (v === 'real') return real;
	const e = v === 'zero-tilt' ? ECCENTRICITY : 0;
	const tilt = (v === 'circular' ? OBLIQUITY_DEG : 0) * RAD;

	const sunAt = (tMs: number) => {
		const c = (tMs - J2000_MS) / (36525 * MS_PER_DAY);
		// Mean longitude and mean anomaly, Meeus chapter 25.
		const l0 = 280.46646 + 36000.76983 * c + 0.0003032 * c * c;
		const m = wrap(357.52911 + 35999.05029 * c - 0.0001537 * c * c, 360) * RAD;
		let ecc = m;
		for (let i = 0; i < 6; i++) ecc -= (ecc - e * Math.sin(ecc) - m) / (1 - e * Math.cos(ecc));
		const nu = 2 * Math.atan2(Math.sqrt(1 + e) * Math.sin(ecc / 2), Math.sqrt(1 - e) * Math.cos(ecc / 2));
		const equationOfCentre = Math.atan2(Math.sin(nu - m), Math.cos(nu - m));
		const lambda = l0 * RAD + equationOfCentre;
		return { l0, lambda, nu };
	};

	return {
		id: `teaching-earth:${v}`,
		coverage: real.coverage,
		sun(tMs) {
			const { lambda, nu } = sunAt(tMs);
			return {
				raHours: wrap(Math.atan2(Math.cos(tilt) * Math.sin(lambda), Math.cos(lambda)) / RAD / 15, 24),
				decDeg: Math.asin(Math.sin(tilt) * Math.sin(lambda)) / RAD,
				distanceAu: (1.000001018 * (1 - e * e)) / (1 + e * Math.cos(nu))
			};
		},
		eclipticLongitudeDeg: (tMs) => wrap(sunAt(tMs).lambda / RAD, 360),
		// The sky clock follows the mean Sun, so E is exactly the gap between the mean Sun and the model's Sun.
		gastHours: (tMs) => wrap(sunAt(tMs).l0 / 15 + wrap(tMs, MS_PER_DAY) / 3_600_000 - 12, 24)
	};
}
