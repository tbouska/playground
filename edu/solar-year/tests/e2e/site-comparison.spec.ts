import { expect, test, type Page } from '@playwright/test';

test.beforeEach(async ({ page }) => {
	await page.clock.setFixedTime(new Date('2026-12-13T11:00:00Z'));
	await page.addInitScript(() => localStorage.setItem('solar-year:prefs', '{"v":1,"lang":"en"}'));
	await page.goto('./light-time');
});

const site = (page: Page, id: string) => page.getByTestId('site-comparison').locator(`tr[data-site="${id}"]`);
const minutes = (text: string) => Number(text.slice(0, 2)) * 60 + Number(text.slice(3, 5));

test('each_city_reads_noon_by_the_formula_on_one_clock', async ({ page }) => {
	// REQ-005.2: 720 - E - 4 x longitude + offset. E on 13 December 2026 is +5.9 minutes; the clock is UTC+1.
	const longitudes = { equator: 15, 'meridian-15e': 15, cheb: 12.37, pribram: 14.01, ostrava: 18.26, greenwich: 0 };
	for (const [id, longitude] of Object.entries(longitudes)) {
		const cell = site(page, id).locator('[data-column="noon"]');
		await expect(cell).toHaveText(/^\d\d:\d\d$/);
		expect(Math.abs(minutes(await cell.innerText()) - (720 - 5.9 - 4 * longitude + 60)), id).toBeLessThanOrEqual(1);
	}
});

test('comparing_leaves_the_main_observer_until_the_learner_uses_one', async ({ page }) => {
	const place = page.getByLabel('Place', { exact: true });
	await page.getByLabel('Comparison place 1').selectOption('norway-tromso');
	await page.getByLabel('Comparison place 2').selectOption('australia-melbourne');
	await expect(site(page, 'norway-tromso')).toBeVisible();
	await expect(site(page, 'australia-melbourne')).toBeVisible();
	await expect(place).toHaveValue('pribram');
	await page.getByLabel('Comparison place 1').selectOption('');
	await expect(site(page, 'norway-tromso')).toHaveCount(0);
	await expect(site(page, 'australia-melbourne')).toBeVisible();
	await expect(place).toHaveValue('pribram');
	await page.getByRole('button', { name: 'Use this observer: Ostrava' }).click();
	await expect(place).toHaveValue('ostrava');
});
