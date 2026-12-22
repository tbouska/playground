import { defineConfig, devices } from '@playwright/test';

// The Pages subpath of the published site; the build and the tests use the same one.
export const BASE_PATH = '/playground/solar-year';
const PORT = 4173;

export default defineConfig({
	testDir: 'tests/e2e',
	testMatch: '**/*.spec.ts',
	fullyParallel: true,
	forbidOnly: !!process.env.CI,
	retries: process.env.CI ? 2 : 0,
	reporter: process.env.CI ? 'github' : 'list',
	use: {
		baseURL: `http://localhost:${PORT}${BASE_PATH}/`,
		trace: 'on-first-retry',
		screenshot: 'only-on-failure'
	},
	projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
	webServer: {
		command: `npm run build && npm run preview -- --port ${PORT} --strictPort`,
		url: `http://localhost:${PORT}${BASE_PATH}/`,
		env: { BASE_PATH },
		reuseExistingServer: false,
		timeout: 120_000
	}
});
