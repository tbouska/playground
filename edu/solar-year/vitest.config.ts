import { svelte } from '@sveltejs/vite-plugin-svelte';
import { defineConfig } from 'vitest/config';

// `#lib/*` comes from the "imports" field of package.json, so Vite and Vitest resolve it without an alias.
export default defineConfig({
	// Compiles the runes of `*.svelte.ts` modules, so their logic can be tested.
	plugins: [svelte({ configFile: false })],
	test: {
		include: ['tests/unit/**/*.test.ts'],
		environment: 'node',
		globalSetup: ['tests/setup/write-version.ts']
	}
});
