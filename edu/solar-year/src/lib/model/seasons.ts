import { findRoot } from '#lib/model/events.ts';
import type { SunProvider } from '#lib/provider/earth.ts';

export interface SeasonInstants {
	marchEquinoxMs: number;
	juneSolsticeMs: number;
	septemberEquinoxMs: number;
	decemberSolsticeMs: number;
}

const MS_PER_DAY = 86_400_000;
// The wrapped difference is continuous through its target and jumps only 180 degrees away from it; a true root has no residual.
const ROOT_RESIDUAL_DEG = 0.01;
const wrap180 = (d: number) => ((((d + 180) % 360) + 360) % 360) - 180;

/**
 * Equinoxes and solstices of a UTC calendar year: the instants the apparent solar longitude of date reaches
 * 0, 90, 180 and 270 degrees. The wrapped signed difference to the target has no jump at the 0/360 seam.
 */
export function seasonInstants(p: SunProvider, year: number): SeasonInstants {
	const start = Date.UTC(year, 0, 1);
	const end = Date.UTC(year + 1, 0, 1);
	const at = (target: number): number => {
		const f = (t: number) => wrap180(p.eclipticLongitudeDeg(t) - target);
		const roots = findRoot(f, start, end, MS_PER_DAY, 100).filter((t) => Math.abs(f(t)) < ROOT_RESIDUAL_DEG);
		if (roots.length !== 1) throw new RangeError(`expected one solar longitude ${target} in ${year}, found ${roots.length}`);
		return roots[0];
	};
	return { marchEquinoxMs: at(0), juneSolsticeMs: at(90), septemberEquinoxMs: at(180), decemberSolsticeMs: at(270) };
}
