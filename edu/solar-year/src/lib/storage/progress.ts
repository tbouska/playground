// Lesson completion on this device (REQ-013.5, .6). A marker and a time, no score.
import { openDB } from 'idb';

export interface LessonProgress {
	lessonId: string;
	doneAtMs: number;
}

const DB = 'solar-year';
const STORE = 'lessonProgress';

/** Markers that storage refused: kept for this visit, and offered in the export. */
const unsaved = new Map<string, number>();
export const hasUnsavedProgress = () => unsaved.size > 0;

async function withDb<T>(use: (db: Awaited<ReturnType<typeof openDB>>) => Promise<T>): Promise<T> {
	// Later stores get their own `oldVersion` branch here.
	const db = await openDB(DB, 1, {
		upgrade(d, oldVersion) {
			if (oldVersion < 1) d.createObjectStore(STORE, { keyPath: 'lessonId' });
		}
	});
	try {
		return await use(db);
	} finally {
		db.close();
	}
}

export async function markLessonDone(lessonId: string, atMs: number): Promise<void> {
	try {
		await withDb((db) => db.put(STORE, { lessonId, doneAtMs: atMs } satisfies LessonProgress));
		unsaved.delete(lessonId);
	} catch {
		unsaved.set(lessonId, atMs);
	}
}

/** Everything known: the stored markers, then the ones only this visit holds. */
export async function allProgress(): Promise<LessonProgress[]> {
	let stored: LessonProgress[] = [];
	try {
		stored = await withDb((db) => db.getAll(STORE));
	} catch {
		// storage is blocked: only this visit's markers exist
	}
	const all = new Map(stored.map((p) => [p.lessonId, p.doneAtMs]));
	for (const [id, at] of unsaved) all.set(id, at);
	return [...all].map(([lessonId, doneAtMs]) => ({ lessonId, doneAtMs }));
}

export async function lessonDone(lessonId: string): Promise<number | null> {
	return (await allProgress()).find((p) => p.lessonId === lessonId)?.doneAtMs ?? null;
}

/** Clears lesson progress only (REQ-013.7). Rejects when the stored markers could not be cleared. */
export async function resetProgress(): Promise<void> {
	await withDb((db) => db.clear(STORE));
	unsaved.clear();
}
