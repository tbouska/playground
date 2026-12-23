import { expect, test } from '@playwright/test';

test('start_page_loads_at_the_pages_subpath', async ({ page }) => {
	await page.goto('./');
	await expect(page).toHaveTitle(/Sluneční rok/);
	await expect(page.locator('main')).toBeAttached();
});
