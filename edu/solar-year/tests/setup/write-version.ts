import { writeVersion } from '../../scripts/write-version.mjs';

// Unit tests import src/lib/version.ts, so make sure it exists and is current before they run.
export default function setup() {
	writeVersion();
}
