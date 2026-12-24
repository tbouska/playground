import type { Clock, RowClock } from '#lib/clock/civil.ts';
import type { ShadowResult } from '#lib/model/geometry.ts';
import type { AnalemmaSample } from '#lib/model/analemma.ts';
import type { NoonPoint, SolarNoon } from '#lib/model/noon.ts';
import type { Band, DayRow } from '#lib/model/rows.ts';
import type { Observer, Scenario } from '#lib/scenario/types.ts';

export type Group = 'snapshot' | 'rows' | 'annual' | 'analemma';
export type Req = { revision: number; group: Group; scenario: Scenario; range?: { fromDate: string; days: number }; rowClock?: RowClock; /** Extra places of an `annual` request. */ compare?: Observer[] };
export type SlotKey = `${Group}:${'main' | 'compare-1' | 'compare-2' | 'compare-3'}`;

export interface ClockReadout {
	clock: Clock['kind'];
	zoneId?: string;
	/** Minutes east of UTC; fractional for the solar clocks. */
	utcOffsetMin: number;
	/** The reading as a UTC-formatted time: instant plus offset. Read its date and time with the UTC getters. */
	localMs: number;
}

export interface Snapshot {
	altitudeDeg: number;
	azimuthDeg: number | null;
	hourAngleHours: number;
	declinationDeg: number;
	/** The local phase of the sky at the instant. */
	band: Band;
	/** For a 1 m gnomon; scale the length by the real height. */
	shadowPerMetre: ShadowResult;
	equationOfTimeMin: number;
	clocks: ClockReadout[];
}

/** The year and day of the selected instant on the row clock: the noon panel and the site comparison. */
export interface AnnualData {
	year: number;
	date: string;
	/** Null when there is no upper transit on that day. */
	noon: (SolarNoon & { transitMs: number }) | null;
	curves: { civil: NoonPoint[]; standard: NoonPoint[]; meanSolar: NoonPoint[] };
	/** The six comparison cities, then the learner's comparison places, all on the row clock. */
	sites: { observer: Observer; row: DayRow }[];
}

export interface AnalemmaData {
	year: number;
	meanSolarHour: number;
	samples: AnalemmaSample[];
	/** The sample of the selected instant's local mean solar date. */
	selectedDate: string;
	/** Selected local mean solar time minus the sampling time, in minutes. */
	differenceMin: number;
}

export interface ResultBundle {
	inputRevision: number;
	/** SHA-256, lower-case hex, of the canonical JSON of the scenario. */
	scenarioFingerprint: string;
	providerId: string;
	modelVersion: string;
	dataVersion: string;
	coverage: { fromMs: number; toMs: number };
	provenance: string[];
	snapshot?: Snapshot;
	/** The rows of `rowsRange`. In a partial result that is the chunk just finished, in the final result the whole range. */
	rows?: DayRow[];
	rowsRange?: { fromDate: string; days: number };
	/** The clock the rows were built on, so old rows are never read on a newer clock. */
	rowClock?: RowClock;
	annual?: AnnualData;
	analemma?: AnalemmaData;
}

export type Res =
	| { revision: number; group: Group; bundle: ResultBundle; partial?: true }
	| { revision: number; group: Group; error: { code: string; message: string } };

/** One request on the wire, with the slot and an id the coordinator uses to match the reply. */
export interface Envelope {
	id: number;
	slot: SlotKey;
	req: Req;
}
export interface Reply {
	id: number;
	slot: SlotKey;
	res: Res;
}

export const isFinal = (res: Res): boolean => !('partial' in res && res.partial);
