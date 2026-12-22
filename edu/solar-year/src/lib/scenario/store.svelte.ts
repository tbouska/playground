import { pushState, replaceState } from '$app/navigation';
import { initialState, step, type PresetClock, type ScenarioAction, type StoreState } from '#lib/scenario/actions.ts';
import type { LinkVersions } from '#lib/scenario/types.ts';
import { decodeScenario, encodeScenario, type VersionDiff } from '#lib/scenario/url.ts';

export interface StoreOptions {
	versions: LinkVersions;
	presetClock: PresetClock;
	nowMs: number;
	/** `location.hash` at start; empty or absent starts from the defaults. */
	fragment?: string;
	lang?: 'cs' | 'en';
}

/**
 * The one place the scenario lives in the browser. Each accepted action bumps `revision` once and writes the link:
 * `replaceState` while a slider moves (commit false), `pushState` on a committed change, so Back restores the last
 * committed selection. Create it on the client (it reads and writes the location), never during prerender.
 */
export function createScenarioStore(o: StoreOptions) {
	const decoded = o.fragment ? decodeScenario(o.fragment, o.versions) : null;
	const ok = decoded && !('error' in decoded) ? decoded : null;

	let state = $state<StoreState>(ok ? { scenario: ok.scenario, view: ok.view, revision: 0 } : initialState(o.nowMs, o.presetClock));
	let lang = $state<'cs' | 'en' | undefined>(ok?.lang ?? o.lang);
	let versionDiff = $state<VersionDiff>(ok?.versionDiff ?? []);
	let linkError = $state<'unsupported-version' | 'invalid' | null>(decoded && 'error' in decoded ? decoded.error : null);
	let lastError = $state<string | null>(null);

	function writeLink(commit: boolean) {
		const url = new URL(location.href);
		url.hash = encodeScenario(state.scenario, state.view, o.versions, lang);
		void (commit ? pushState : replaceState)(url, {});
	}

	function restoreFromLocation(): boolean {
		const d = decodeScenario(location.hash, o.versions);
		if ('error' in d) {
			linkError = d.error;
			return false;
		}
		state = { scenario: d.scenario, view: d.view, revision: state.revision + 1 };
		versionDiff = d.versionDiff;
		linkError = null;
		if (d.lang) lang = d.lang;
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
		setLang(next: 'cs' | 'en') {
			lang = next;
			writeLink(false);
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
