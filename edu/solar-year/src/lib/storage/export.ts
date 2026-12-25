// The learner's progress as JSON text (REQ-013.6). There is no import in this release.
import { allProgress } from '#lib/storage/progress.ts';

export async function exportProgress(): Promise<string> {
	return JSON.stringify(
		{
			v: 1,
			units: { doneAtMs: 'milliseconds since 1970-01-01T00:00:00Z' },
			clockContext: 'UTC, read from the clock of this device',
			lessonProgress: await allProgress()
		},
		null,
		2
	);
}
