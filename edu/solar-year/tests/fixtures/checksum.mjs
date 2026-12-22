import { createHash } from 'node:crypto';

// One checksum rule for generators and tests: sha-256 of the compact JSON of `cases`.
export function checksumOf(cases) {
	return createHash('sha256').update(JSON.stringify(cases)).digest('hex');
}
