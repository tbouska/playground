import { isFinal, type Envelope, type Reply, type Req, type Res, type SlotKey } from '#lib/worker/protocol.ts';

/** Where requests go and replies come from: a Web Worker, or the inline fallback. */
export interface Transport {
	post(env: Envelope): void;
	onReply(cb: (r: Reply) => void): void;
	/** The worker crashed or could not start. */
	onFailure(cb: (message: string) => void): void;
}

export interface Coordinator {
	request(slot: SlotKey, r: Req): void;
	onResult(cb: (slot: SlotKey, r: Res) => void): void;
	latestRevision(slot: SlotKey): number;
}

interface SlotState {
	latest: number;
	running: { id: number; req: Req } | null;
	queued: Req | null;
}

/**
 * Keeps at most one running and one queued request per slot, so scrubbing never builds a backlog: a request that has not
 * started is replaced by the newest. A result older than the newest revision requested for its slot is dropped.
 */
export function createCoordinator(transport: Transport): Coordinator {
	const slots = new Map<SlotKey, SlotState>();
	const listeners: ((slot: SlotKey, r: Res) => void)[] = [];
	let nextId = 0;

	const state = (slot: SlotKey): SlotState => {
		let s = slots.get(slot);
		if (!s) slots.set(slot, (s = { latest: -1, running: null, queued: null }));
		return s;
	};
	const emit = (slot: SlotKey, r: Res) => listeners.forEach((cb) => cb(slot, r));
	const startQueued = (slot: SlotKey, s: SlotState) => {
		const req = s.queued;
		if (!req) return;
		s.queued = null;
		s.running = { id: ++nextId, req };
		transport.post({ id: s.running.id, slot, req });
	};

	transport.onReply(({ id, slot, res }) => {
		const s = slots.get(slot);
		// A reply that does not belong to the request now running (a late or repeated one) is ignored.
		if (!s || !s.running || s.running.id !== id) return;
		if (res.revision >= s.latest) emit(slot, res);
		if (isFinal(res)) {
			s.running = null;
			startQueued(slot, s);
		}
	});

	transport.onFailure((message) => {
		for (const [slot, s] of slots) {
			const failed = s.running?.req ?? s.queued;
			s.running = null;
			s.queued = null;
			if (failed) emit(slot, { revision: failed.revision, group: failed.group, error: { code: 'worker-failed', message } });
		}
	});

	return {
		request(slot, r) {
			const s = state(slot);
			if (r.revision < s.latest) return; // an older request than one already made: nothing to show for it
			s.latest = r.revision;
			s.queued = r;
			if (!s.running) startQueued(slot, s);
		},
		onResult(cb) {
			listeners.push(cb);
		},
		latestRevision: (slot) => slots.get(slot)?.latest ?? -1
	};
}

/**
 * Holds results per slot and shows a new revision only when every visible slot has finished it, so the views of a route
 * change together. Until then the earlier figures stay and `updating` is true. An error result counts as finished.
 */
export function createResultSwap(visible: SlotKey[]) {
	const finished = new Map<number, Map<SlotKey, Res>>();
	let shown = new Map<SlotKey, Res>();
	let shownRevision = -1;
	let requested = -1;
	return {
		/** Call when a request is made, so `updating` is true from then. */
		noteRequest(revision: number) {
			requested = Math.max(requested, revision);
		},
		accept(slot: SlotKey, res: Res) {
			if (!isFinal(res) || !visible.includes(slot) || res.revision <= shownRevision) return;
			const set = finished.get(res.revision) ?? new Map<SlotKey, Res>();
			set.set(slot, res);
			finished.set(res.revision, set);
			if (visible.every((v) => set.has(v))) {
				shown = new Map(set);
				shownRevision = res.revision;
				for (const r of finished.keys()) if (r <= shownRevision) finished.delete(r);
			}
		},
		get shown(): ReadonlyMap<SlotKey, Res> { return shown; },
		get shownRevision() { return shownRevision; },
		get updating() { return requested > shownRevision; }
	};
}

/** A coordinator on a real Web Worker. Call it in the browser only; a failure to start is reported through `onFailure`. */
export function createWorkerTransport(): Transport {
	let reply: (r: Reply) => void = () => {};
	let failure: (m: string) => void = () => {};
	const worker = new Worker(new URL('./solver.worker.ts', import.meta.url), { type: 'module' });
	worker.onmessage = (e: MessageEvent<Reply>) => reply(e.data);
	worker.onerror = (e) => failure(e.message || 'the worker stopped');
	worker.onmessageerror = () => failure('the worker sent a message that could not be read');
	return {
		post: (env) => worker.postMessage(env),
		onReply: (cb) => { reply = cb; },
		onFailure: (cb) => { failure = cb; }
	};
}
