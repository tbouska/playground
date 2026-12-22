import { checksumOf } from './checksum.mjs';

/** Header every fixture file carries (REQ-016.1). Reference outputs stay as the source returned them. */
export interface FixtureHeader {
	schemaVersion: 1;
	id: string;
	source: { name: string; version: string; url: string };
	recipe: string; // the command that regenerates the file
	generatedAt: string; // ISO 8601 UTC
	units: Record<string, string>;
	coordinateType: string;
	datum: string;
	frames: string;
	correctionMode: string;
	thresholds: Record<string, number>; // degrees, geometric center of the Sun
	toleranceMinutes: number;
	checksum: string; // sha-256 of JSON.stringify(cases)
}

export interface Fixture<C = unknown> extends FixtureHeader {
	cases: C[];
}

const HEADER_STRINGS = ['id', 'recipe', 'generatedAt', 'coordinateType', 'datum', 'frames', 'correctionMode'] as const;

/** Returns a list of problems; an empty list means the fixture is well formed and its checksum matches. */
export function validateFixture(input: unknown): string[] {
	const problems: string[] = [];
	if (typeof input !== 'object' || input === null) return ['fixture is not an object'];
	const f = input as Record<string, unknown>;
	if (f.schemaVersion !== 1) problems.push('schemaVersion must be 1');
	for (const key of HEADER_STRINGS) {
		if (typeof f[key] !== 'string' || (f[key] as string) === '') problems.push(`${key} must be a non-empty string`);
	}
	const source = f.source as Record<string, unknown> | undefined;
	if (!source || typeof source.name !== 'string' || typeof source.version !== 'string' || typeof source.url !== 'string') {
		problems.push('source needs name, version and url');
	}
	if (typeof f.units !== 'object' || f.units === null) problems.push('units must be an object');
	const thresholds = f.thresholds as Record<string, unknown> | undefined;
	if (!thresholds || Object.values(thresholds).some((v) => typeof v !== 'number')) problems.push('thresholds must map names to numbers');
	if (typeof f.toleranceMinutes !== 'number' || f.toleranceMinutes <= 0) problems.push('toleranceMinutes must be a positive number');
	if (typeof f.generatedAt === 'string' && Number.isNaN(Date.parse(f.generatedAt))) problems.push('generatedAt is not a date');
	if (!Array.isArray(f.cases) || f.cases.length === 0) {
		problems.push('cases must be a non-empty array');
	} else if (checksumOf(f.cases) !== f.checksum) {
		problems.push('checksum does not match cases');
	}
	return problems;
}
