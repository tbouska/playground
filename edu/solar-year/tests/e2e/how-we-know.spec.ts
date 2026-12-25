import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';

test('each_result_discloses_the_versions_and_sources_it_was_made_with', async ({ page }) => {
	await page.goto('./light-time');
	// Read here: the web server's build writes this file before the tests run.
	const text = readFileSync(new URL('../../src/lib/version.ts', import.meta.url), 'utf8');
	const version = (name: string) => new RegExp(`${name} = '([^']+)'`).exec(text)![1];

	for (const topic of ['snapshot', 'rows', 'noon', 'sundial', 'analemma', 'sites']) {
		const how = page.getByTestId(`how-${topic}`);
		await expect(how).not.toHaveAttribute('open');
		await how.locator('summary').click();
		await expect(how).toContainText(version('MODEL_VERSION'));
		await expect(how).toContainText(version('DATA_VERSION'));
		await expect(how.locator('[data-source="usno-api"]')).toBeVisible();
		await expect(how.locator('code')).toBeVisible();
	}
});

test('a_teaching_model_is_not_called_checked', async ({ page }) => {
	await page.goto('./light-time');
	await page.locator('select').filter({ has: page.locator('option[value="zero-tilt"]') }).selectOption('zero-tilt');
	const how = page.getByTestId('how-snapshot');
	await how.locator('summary').click();
	await expect(how.locator('[data-source="meeus"]')).toBeVisible();
	await expect(how).toContainText('výukový model vymyšlené Země');
	await expect(how).not.toContainText('ověřeny proti');
	await expect(how.locator('[data-source="usno-api"]')).toHaveCount(0);
});
