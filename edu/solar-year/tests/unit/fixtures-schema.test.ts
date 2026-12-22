import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { validateFixture } from '../fixtures/schema';

const dir = new URL('../fixtures/', import.meta.url);
const files = readdirSync(dir).filter((name) => name.endsWith('.json'));

describe('fixture files', () => {
	it('exist_for_the_generators_that_ran', () => {
		expect(files.length).toBeGreaterThan(0);
	});

	for (const name of files) {
		it(`${name}_has_a_complete_header_and_a_matching_checksum`, () => {
			const fixture = JSON.parse(readFileSync(new URL(name, dir), 'utf8'));
			expect(validateFixture(fixture)).toEqual([]);
		});
	}

	it('rejects_a_fixture_whose_cases_changed_after_the_checksum', () => {
		const name = files[0];
		const fixture = JSON.parse(readFileSync(new URL(name, dir), 'utf8'));
		fixture.cases = [...fixture.cases, { id: 'tampered' }];
		expect(validateFixture(fixture)).toContain('checksum does not match cases');
	});

	it('rejects_a_fixture_without_provenance_fields', () => {
		const problems = validateFixture({ schemaVersion: 1, cases: [{}] });
		expect(problems).toContain('source needs name, version and url');
		expect(problems).toContain('recipe must be a non-empty string');
	});
});
