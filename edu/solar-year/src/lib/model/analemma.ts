// The analemma (REQ-007): the Sun sampled once a day at one local mean solar time. No zone or DST is involved.
import { THRESHOLDS } from '#lib/model/events.ts';
import { sunAltAz, type ObserverPoint } from '#lib/model/geometry.ts';
import { equationOfTimeMin } from '#lib/model/noon.ts';
import type { SunProvider } from '#lib/provider/earth.ts';

export interface AnalemmaSample {
	dateIso: string;
	instantUtcMs: number;
	declinationDeg: number;
	equationOfTimeMin: number;
	altitudeDeg: number;
	azimuthDeg: number | null;
	/** Above the rise and set altitude. */
	visible: boolean;
}

export function analemmaSamples(p: SunProvider, o: ObserverPoint, year: number, meanSolarHour: number): AnalemmaSample[] {
	const days = (Date.UTC(year + 1, 0, 1) - Date.UTC(year, 0, 1)) / 86_400_000;
	return Array.from({ length: days }, (_, i) => {
		const day = Date.UTC(year, 0, 1 + i);
		const instantUtcMs = day + (meanSolarHour - o.longitudeEastDeg / 15) * 3_600_000;
		const at = sunAltAz(p, o, instantUtcMs);
		return {
			dateIso: new Date(day).toISOString().slice(0, 10),
			instantUtcMs,
			declinationDeg: at.declinationDeg,
			equationOfTimeMin: equationOfTimeMin(p, instantUtcMs),
			altitudeDeg: at.altitudeDeg,
			azimuthDeg: at.azimuthDeg,
			visible: at.altitudeDeg > THRESHOLDS['rise-set']
		};
	});
}
