import type { Clock } from '#lib/clock/civil.ts';
import { presetSite } from '#lib/model/coverage.ts';
import {
	clockFitsObserver, isDateString, isEarthVariant, isNum, isSlug, MAX_COMPARE, MAX_DAYS, parseClock, parseObserver, parseRowClock, sameClock,
	type EarthVariant, type Observer, type Scenario, type ViewState
} from '#lib/scenario/types.ts';

/** What a screen reads: the scenario, the view, and a revision that rises by one for each accepted change. */
export interface StoreState {
	scenario: Scenario;
	view: ViewState;
	revision: number;
}

export type ScenarioAction =
	| { type: 'set-instant'; instantUtcMs: number }
	| { type: 'set-observer'; observer: Observer }
	| { type: 'set-clock'; clock: Clock }
	| { type: 'set-window'; fromDate: string; days: number }
	| { type: 'set-baseline'; date: string }
	| { type: 'set-compare'; slot: 1 | 2 | 3; observer: Observer | null }
	| { type: 'set-variant'; variant: EarthVariant }
	| { type: 'set-magnify'; k: number }
	| { type: 'open-panel'; panel: string };

export type StepResult = { ok: true; state: StoreState } | { ok: false; error: string };

/** The default clock of a preset site, or undefined for an unknown site. Tests pass their own table. */
export type PresetClock = (siteId: string) => Clock | undefined;

export const presetClock: PresetClock = (siteId) => presetSite(siteId)?.clock;

/** A longitude in [-180, 180). One already there is returned as typed, without rounding noise. */
export const normalizeLongitude = (deg: number) => (deg >= -180 && deg < 180 ? deg : ((((deg + 180) % 360) + 360) % 360) - 180);

export type CustomSite =
	| { ok: true; observer: Observer; clock: Clock }
	| { ok: false; error: 'latitude' | 'longitude' | 'zone' | 'height' };

/**
 * A place the learner typed (REQ-008.2, .4). It has no zone of its own, so the caller must name a civil zone or a fixed offset.
 * Dispatch `set-clock` with the returned clock, then `set-observer`.
 */
export function createCustomSite(latitudeDeg: number, longitudeDeg: number, clock: Clock | undefined, heightM = 0): CustomSite {
	if (!isNum(latitudeDeg) || latitudeDeg < -90 || latitudeDeg > 90) return { ok: false, error: 'latitude' };
	if (!isNum(longitudeDeg)) return { ok: false, error: 'longitude' };
	const zoned = parseClock(clock);
	if (!zoned || (zoned.kind !== 'civil' && zoned.kind !== 'fixed-offset')) return { ok: false, error: 'zone' };
	const longitudeEastDeg = normalizeLongitude(longitudeDeg);
	const observer = parseObserver({
		kind: 'custom', bodyId: 'earth', datumId: 'wgs84', latitudeDeg, longitudeEastDeg, heightM,
		// At a pole every direction is south or north: the entered longitude fixes where azimuth counts from.
		...(Math.abs(latitudeDeg) === 90 ? { poleMeridianEastDeg: longitudeEastDeg } : {})
	});
	return observer ? { ok: true, observer, clock: zoned } : { ok: false, error: 'height' };
}

const reject = (error: string): StepResult => ({ ok: false, error });

export function initialState(nowMs: number, presetClock: PresetClock, magnifyK = 10): StoreState {
	const clock: Clock = presetClock('pribram') ?? { kind: 'earth-utc' };
	const rowClock = parseRowClock(clock) ?? { kind: 'earth-utc' as const };
	return {
		scenario: {
			schemaVersion: 1, instantUtcMs: nowMs, observer: { kind: 'preset', siteId: 'pribram' }, physics: { kind: 'real', bodyId: 'earth', profileId: 'earth-2000-2050', variant: 'real' },
			clock, calendar: { kind: 'proleptic-gregorian' }, layerProfileId: 'earth-standard'
		},
		view: { fromDate: new Date(nowMs).toISOString().slice(0, 10), days: 7, rowClock, magnifyK, panel: 'summary', compare: [] },
		revision: 0
	};
}

/** Applies one user action. A rejected action changes nothing and does not move the revision. */
export function step(state: StoreState, action: ScenarioAction, presetClock: PresetClock): StepResult {
	const { scenario, view } = state;
	const accept = (s: Partial<Scenario>, v: Partial<ViewState> = {}): StepResult => ({
		ok: true,
		state: { scenario: { ...scenario, ...s }, view: { ...view, ...v }, revision: state.revision + 1 }
	});

	switch (action.type) {
		case 'set-instant':
			return isNum(action.instantUtcMs) && Math.abs(action.instantUtcMs) <= 8.64e15 ? accept({ instantUtcMs: action.instantUtcMs }) : reject('the instant is not a valid time');

		case 'set-observer': {
			const observer = parseObserver(action.observer);
			if (!observer) return reject('the observer is not valid');
			if (observer.kind === 'preset' && presetClock(observer.siteId) === undefined) return reject(`unknown preset site ${observer.siteId}`);
			if (!clockFitsObserver(observer, scenario.clock)) return reject('a custom observer needs a civil clock with a time zone, or a fixed offset');
			// A preset switch moves the clock only when the clock is still the previous preset's own default.
			const previous = scenario.observer.kind === 'preset' ? presetClock(scenario.observer.siteId) : undefined;
			const next = observer.kind === 'preset' ? presetClock(observer.siteId) : undefined;
			const follows = next !== undefined && previous !== undefined && sameClock(scenario.clock, previous);
			const clock = follows ? next : scenario.clock;
			const rowClock = follows ? (parseRowClock(next) ?? view.rowClock) : view.rowClock;
			return accept({ observer, clock }, { rowClock });
		}

		case 'set-clock': {
			const clock = parseClock(action.clock);
			if (!clock) return reject('the clock is not valid or its time zone is unknown');
			if (!clockFitsObserver(scenario.observer, clock)) return reject('a custom observer needs a civil clock with a time zone, or a fixed offset');
			// The rows follow the clock when it can carry rows; the mean and apparent solar clocks only label an instant.
			return accept({ clock }, { rowClock: parseRowClock(clock) ?? view.rowClock });
		}

		case 'set-window':
			return isDateString(action.fromDate) && Number.isInteger(action.days) && action.days >= 1 && action.days <= MAX_DAYS
				? accept({}, { fromDate: action.fromDate, days: action.days })
				: reject(`the window needs a real date and 1 to ${MAX_DAYS} days`);

		case 'set-baseline':
			return isDateString(action.date) ? accept({}, { baselineDate: action.date }) : reject('the baseline is not a real date');

		case 'set-compare': {
			const i = action.slot - 1;
			if (!Number.isInteger(i) || i < 0 || i >= MAX_COMPARE) return reject('the compare slot must be 1, 2 or 3');
			if (action.observer === null) return i < view.compare.length ? accept({}, { compare: view.compare.filter((_, k) => k !== i) }) : reject('that compare slot is empty');
			const observer = parseObserver(action.observer);
			if (!observer) return reject('the observer is not valid');
			if (observer.kind === 'preset' && presetClock(observer.siteId) === undefined) return reject(`unknown preset site ${observer.siteId}`);
			if (i > view.compare.length) return reject('fill the compare slots in order');
			const compare = [...view.compare];
			compare[i] = observer;
			return accept({}, { compare });
		}

		case 'set-variant':
			return isEarthVariant(action.variant) ? accept({ physics: { ...scenario.physics, variant: action.variant } }) : reject('unknown Earth variant');

		case 'set-magnify':
			return isNum(action.k) && action.k >= 1 && action.k <= 1000 ? accept({}, { magnifyK: action.k }) : reject('the magnifier factor must be 1 to 1000');

		case 'open-panel':
			return isSlug(action.panel) ? accept({}, { panel: action.panel }) : reject('the panel name is not valid');
	}
}
