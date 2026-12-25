import { pushState, replaceState } from '$app/navigation';
import { initialState, step, type PresetClock, type ScenarioAction, type StoreState } from '#lib/scenario/actions.ts';
import type { LinkVersions } from '#lib/scenario/types.ts';
import { decodeScenario, encodeScenario, type DecodeResult, type VersionDiff } from '#lib/scenario/url.ts';

export interface StoreOptions {
	versions: LinkVersions;
	presetClock: PresetClock;
	nowMs: number;
	/** `location.hash` at start; empty or absent starts from the defaults. */
	fragment?: string;
	lang?: 'cs' | 'en';
	magnifyK?: number;
}

/**
 * The one place the scenario lives in the browser. Each accepted action bumps `revision` once and writes the link:
 * `replaceState` while a slider moves (commit false), `pushState` on a committed change, so Back restores the last
 * committed selection. Create it on the client (it reads and writes the location), never during prerender.
 */
export function createScenarioStore(o: StoreOptions) {
	/** A decoded link that also names only places this build knows. */
	const read = (fragment: string): DecodeResult => {
		const d = decodeScenario(fragment, o.versions);
		if ('error' in d) return d;
		const known = [d.scenario.observer, ...d.view.compare].every((p) => p.kind !== 'preset' || o.presetClock(p.siteId) !== undefined);
		return known ? d : { error: 'invalid' };
	};
	const decoded = o.fragment ? read(o.fragment) : null;
	const ok = decoded && !('error' in decoded) ? decoded : null;
	const initial = initialState(o.nowMs, o.presetClock, o.magnifyK);
	const startHref = typeof location === 'undefined' ? '' : location.href;
	/** True while the current history entry holds a slider position that is not committed yet. */
	let provisional = false;

	let state = $state<StoreState>(ok ? { scenario: ok.scenario, view: ok.view, revision: 0 } : initial);
	let lang = $state<'cs' | 'en' | undefined>(ok?.lang ?? o.lang);
	let versionDiff = $state<VersionDiff>(ok?.versionDiff ?? []);
	let linkError = $state<'unsupported-version' | 'invalid' | null>(decoded && 'error' in decoded ? decoded.error : null);
	let lastError = $state<string | null>(null);

	/** Set once the learner picks a language: an older entry's language no longer applies. */
	let chosen = o.lang !== undefined;
	let pending: ReturnType<typeof setTimeout> | undefined;
	let writtenAt = 0;

	function write(push: boolean) {
		clearTimeout(pending);
		pending = undefined;
		writtenAt = Date.now();
		const url = new URL(location.href);
		url.hash = encodeScenario(state.scenario, state.view, o.versions, lang);
		try {
			void (push ? pushState : replaceState)(url, {});
		} catch (e) {
			// A browser may refuse many writes in a short time. The figures stand; the next change writes the link again.
			console.warn('the link was not updated', e);
		}
	}

	// The first move of a slider opens one new entry and later moves replace it, so Back returns to the last commit.
	// Those replacements are spaced out: Safari refuses more than about 100 history writes in 30 seconds.
	function writeLink(commit: boolean) {
		const wait = writtenAt + 350 - Date.now();
		if (!provisional || commit || wait <= 0) write(!provisional);
		else {
			clearTimeout(pending);
			pending = setTimeout(() => write(false), wait);
		}
		provisional = !commit;
	}

	/** Writes a spaced-out move now and keeps the entry. */
	function commit() {
		if (pending !== undefined) write(false);
		provisional = false;
	}

	function restoreFromLocation(): boolean {
		clearTimeout(pending);
		pending = undefined;
		provisional = false;
		// The entry the visit started on may carry no usable link: it stands for the state at the start.
		if (!ok && location.href === startHref) {
			state = { ...initial, revision: state.revision + 1 };
			linkError = decoded && 'error' in decoded ? decoded.error : null;
			return true;
		}
		if (!location.hash) return false;
		const d = read(location.hash);
		if ('error' in d) {
			linkError = d.error;
			return false;
		}
		state = { scenario: d.scenario, view: d.view, revision: state.revision + 1 };
		versionDiff = d.versionDiff;
		linkError = null;
		if (d.lang && !chosen) lang = d.lang;
		return true;
	}

	return {
		get scenario() { return state.scenario; },
		get view() { return state.view; },
		get revision() { return state.revision; },
		get lang() { return lang; },
		/** Versions of an opened link that differ from the running app; a non-empty list means the figures may differ. */
		get versionDiff() { return versionDiff; },
		/** Why an opened link was refused, or null. The defaults are shown instead. */
		get linkError() { return linkError; },
		/** Why the last action was refused, or null. */
		get lastError() { return lastError; },
		dispatch(action: ScenarioAction, commit = true): boolean {
			const r = step(state, action, o.presetClock);
			if (!r.ok) {
				lastError = r.error;
				return false;
			}
			state = r.state;
			lastError = null;
			writeLink(commit);
			return true;
		},
		/**
		 * Runs a whole action list as one change of the current history entry, so Back leaves it in one press.
		 * A rejected action changes nothing. An empty list only writes the link.
		 */
		apply(actions: ScenarioAction[]): boolean {
			let next = state;
			for (const action of actions) {
				const r = step(next, action, o.presetClock);
				if (!r.ok) {
					lastError = r.error;
					return false;
				}
				next = r.state;
			}
			state = next;
			lastError = null;
			// New settings replace whatever an opened link had to say.
			if (actions.length > 0) {
				versionDiff = [];
				linkError = null;
			}
			provisional = false;
			write(false);
			return true;
		},
		/** Keeps a slider position: its history entry stays, and the next change opens a new one. */
		commit,
		/** The language the next link carries. LangSwitch rewrites the current link itself. */
		setLang(next: 'cs' | 'en') {
			lang = next;
			chosen = true;
		},
		/** Re-reads the link after Back or Forward. A link that does not decode leaves the state as it is. */
		restoreFromLocation,
		/** Listens for Back and Forward; returns the function that stops listening. */
		listen(): () => void {
			const onPop = () => void restoreFromLocation();
			window.addEventListener('popstate', onPop);
			return () => window.removeEventListener('popstate', onPop);
		}
	};
}

export type ScenarioStore = ReturnType<typeof createScenarioStore>;
