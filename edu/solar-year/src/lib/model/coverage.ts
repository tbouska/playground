import type { Clock } from '#lib/clock/civil.ts';
import earth from '#lib/data/earth.json';
import sites from '#lib/data/sites.json';

/** A named place of the site list. `source` records where its coordinates were checked. */
export interface ObserverPreset {
	id: string;
	latitudeDeg: number;
	longitudeEastDeg: number;
	datumId: 'wgs84';
	clock: Clock;
	approximate: boolean;
	poleMeridianEastDeg?: number;
	source: { name: string; article?: string; latitudeDeg: number; longitudeEastDeg: number; accessed?: string };
}

export const OBSERVER_PRESETS = sites as ObserverPreset[];
export const presetSite = (id: string): ObserverPreset | undefined => OBSERVER_PRESETS.find((s) => s.id === id);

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
