import { computeStream, createContext, type ComputeContext } from '#lib/worker/compute.ts';
import type { Envelope, Reply } from '#lib/worker/protocol.ts';
import type { Transport } from '#lib/worker/coordinator.ts';

/** The longest rows range the main-thread fallback accepts: past this a browser without workers would freeze (REQ-015). */
export const INLINE_MAX_DAYS = 120;
/** Work is cut into slices of this many milliseconds so the page stays responsive between them. */
export const INLINE_SLICE_MS = 4;

/**
 * A transport that runs the same functions as the worker on the main thread, 4 ms at a time. Used when `Worker` is missing
 * or fails to start. It rejects a rows range over 120 days with an error result instead of freezing the page.
 */
export function createInlineTransport(ctx: ComputeContext = createContext()): Transport {
	let reply: (r: Reply) => void = () => {};
	return {
		post(env: Envelope) {
			const { id, slot, req } = env;
			if (req.group === 'rows' && req.range && req.range.days > INLINE_MAX_DAYS) {
				const res = { revision: req.revision, group: req.group, error: { code: 'range-too-large', message: `without a worker a range is limited to ${INLINE_MAX_DAYS} days` } };
				setTimeout(() => reply({ id, slot, res }), 0);
				return;
			}
			void (async () => {
				// A turn of the event loop first, so a reply is never delivered inside the call that asked for it.
				await new Promise<void>((resolve) => setTimeout(resolve, 0));
				for await (const res of computeStream(ctx, req, { unitDays: 1, chunkDays: 30, yieldEveryMs: INLINE_SLICE_MS })) reply({ id, slot, res });
			})();
		},
		onReply(cb) {
			reply = cb;
		},
		onFailure() {
			// Nothing outside the page can fail here; a computation error already arrives as an error result.
		}
	};
}
