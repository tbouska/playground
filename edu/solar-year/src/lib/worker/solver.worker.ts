import { computeStream, createContext } from '#lib/worker/compute.ts';
import type { Envelope, Reply } from '#lib/worker/protocol.ts';

// The worker scope has no DOM postMessage signature, so the two members used here are typed by hand.
const scope = self as unknown as { onmessage: ((e: MessageEvent<Envelope>) => void) | null; postMessage(message: Reply): void };
const ctx = createContext();

scope.onmessage = async (e) => {
	const { id, slot, req } = e.data;
	for await (const res of computeStream(ctx, req, { unitDays: 30, chunkDays: 30 })) scope.postMessage({ id, slot, res });
};
