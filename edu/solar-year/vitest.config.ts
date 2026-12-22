import { defineConfig } from 'vitest/config';

// `#lib/*` comes from the "imports" field of package.json, so Vite and Vitest resolve it without an alias.
export default defineConfig({
	test: {
		include: ['tests/unit/**/*.test.ts'],
		environment: 'node',
		globalSetup: ['tests/setup/write-version.ts']
	}
});
