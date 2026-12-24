// The one scenario of a visit: the store, the worker behind it, and the results the screens show. Browser only.
import { createEarthProvider } from '#lib/provider/earth.ts';
import { ui } from '#lib/content/lang.svelte.ts';
import { presetClock } from '#lib/scenario/actions.ts';
import { createScenarioStore } from '#lib/scenario/store.svelte.ts';
import { loadPrefs } from '#lib/storage/prefs.ts';
import { DATA_VERSION, MODEL_VERSION } from '#lib/version.ts';
import { createCoordinator, createResultSwap, createWorkerTransport, type Coordinator, type Transport } from '#lib/worker/coordinator.ts';
import { createInlineTransport } from '#lib/worker/inline.ts';
import type { Res, ResultBundle, SlotKey } from '#lib/worker/protocol.ts';

export type Session = ReturnType<typeof create>;

let session: Session | null = null;
/** The session, when a screen has already asked for it. */
export const currentSession = () => session;
export const getSession = (): Session => (session ??= create());

function create() {
	const store = createScenarioStore({
		versions: { providerId: createEarthProvider().id, modelVersion: MODEL_VERSION, dataVersion: DATA_VERSION },
		presetClock,
		nowMs: Date.now(),
		fragment: location.hash,
		lang: ui.chosen,
		magnifyK: loadPrefs().magnify
	});
	store.listen();

	const swap = createResultSwap(['snapshot:main', 'rows:main', 'annual:main', 'analemma:main']);
	let results = $state.raw<{ shown: ReadonlyMap<SlotKey, Res>; updating: boolean; transport: 'worker' | 'inline' }>({
		shown: swap.shown, updating: true, transport: 'worker'
	});
	let transport: 'worker' | 'inline' = 'worker';
	let coordinator: Coordinator;
	/** A link made with other versions shows its differences first (REQ-001.5). */
	let acknowledged = $state(false);

	const publish = () => (results = { shown: swap.shown, updating: swap.updating, transport });

	function connect(kind: 'worker' | 'inline') {
		let t: Transport;
		try {
			t = kind === 'worker' ? createWorkerTransport() : createInlineTransport();
			transport = kind;
		} catch {
			t = createInlineTransport();
			transport = 'inline';
		}
		const mine = createCoordinator(t);
		coordinator = mine;
		mine.onResult((slot, res) => {
			if (mine !== coordinator) return;
			// A worker that cannot start or that crashed is replaced by the main-thread fallback (REQ-015.4).
			if ('error' in res && res.error.code === 'worker-failed' && transport === 'worker') {
				connect('inline');
				refresh();
				return;
			}
			swap.accept(slot, res);
			publish();
		});
	}

	/** Asks for every visible figure of the current revision. */
	function refresh() {
		const revision = store.revision;
		const scenario = $state.snapshot(store.scenario);
		const view = $state.snapshot(store.view);
		swap.noteRequest(revision);
		publish();
		coordinator.request('snapshot:main', { revision, group: 'snapshot', scenario });
		coordinator.request('annual:main', { revision, group: 'annual', scenario, rowClock: view.rowClock, compare: view.compare });
		coordinator.request('analemma:main', { revision, group: 'analemma', scenario });
		coordinator.request('rows:main', { revision, group: 'rows', scenario, range: { fromDate: view.fromDate, days: view.days }, rowClock: view.rowClock });
	}

	connect(typeof Worker === 'undefined' ? 'inline' : 'worker');

	return {
		store,
		refresh,
		get results() { return results; },
		/** The bundle of a visible group, or undefined when it answered with an error. */
		bundle(slot: SlotKey): ResultBundle | undefined {
			const res = results.shown.get(slot);
			return res && 'bundle' in res ? res.bundle : undefined;
		},
		error(slot: SlotKey): string | undefined {
			const res = results.shown.get(slot);
			return res && 'error' in res ? res.error.code : undefined;
		},
		get showVersionNotice() { return store.versionDiff.length > 0 && !acknowledged; },
		acknowledgeVersions() {
			acknowledged = true;
		}
	};
}
