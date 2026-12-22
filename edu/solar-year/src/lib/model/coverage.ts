import earth from '#lib/data/earth.json';

/** The time span the Earth profile covers: [fromMs, toMs), UTC epoch milliseconds. */
export const EARTH_COVERAGE = {
	fromMs: Date.parse(earth.coverage.from),
	toMs: Date.parse(earth.coverage.to)
} as const;

export type CoverageStatus = { status: 'ok' } | { status: 'unavailable'; reason: 'out-of-coverage' };

/** REQ-002.8: an instant outside the profile gets no figure, never an extrapolated one. */
export function coverageStatus(tMs: number, coverage = EARTH_COVERAGE): CoverageStatus {
	return Number.isFinite(tMs) && tMs >= coverage.fromMs && tMs < coverage.toMs
		? { status: 'ok' }
		: { status: 'unavailable', reason: 'out-of-coverage' };
}
