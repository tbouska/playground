import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const pkg = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8')) as {
	dependencies: Record<string, string>;
	devDependencies: Record<string, string>;
};

describe('toolchain', () => {
	it('pins_every_dependency_to_an_exact_version', () => {
		const all = { ...pkg.dependencies, ...pkg.devDependencies };
		const loose = Object.entries(all).filter(([, v]) => !/^\d+\.\d+\.\d+$/.test(v));
		expect(loose).toEqual([]);
	});
});
