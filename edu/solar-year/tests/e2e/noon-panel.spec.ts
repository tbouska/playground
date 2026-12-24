import { expect, test, type Page } from '@playwright/test';

// 13 December 2026, 12:00 in Prague.
test.beforeEach(async ({ page }) => {
	await page.clock.setFixedTime(new Date('2026-12-13T11:00:00Z'));
	await page.addInitScript(() => localStorage.setItem('solar-year:prefs', '{"v":1,"lang":"en"}'));
	await page.goto('./light-time');
});

const panel = (page: Page) => page.getByTestId('noon-panel');
const clock = (page: Page, kind: string) => panel(page).locator(`[data-clock="${kind}"]`);

test('four_clocks_are_named_with_their_readings_and_offsets', async ({ page }) => {
	await expect(clock(page, 'civil')).toContainText('Civil time (Europe/Prague)');
	await expect(clock(page, 'civil')).toContainText('12:00');
	await expect(clock(page, 'fixed-offset')).toContainText('UTC+01:00');
	await expect(clock(page, 'local-mean-solar')).toContainText('11:56');
	await expect(clock(page, 'apparent-solar')).toContainText('12:02');
	// USNO upper transit: 11:58 CET.
	await expect(page.getByTestId('transit')).toHaveText('11:58 (UTC+01:00)');
});

test('the_one_hour_what_if_leaves_the_instant_and_the_sky_unchanged', async ({ page }) => {
	await expect(page.getByTestId('sky')).toContainText('altitude');
	const sky = await page.getByTestId('sky').innerText();
	const readout = await page.getByTestId('readout').innerText();
	const url = page.url();
	await page.getByLabel('What if: clocks one hour ahead').check();
	await expect(clock(page, 'civil').locator('[data-column="what-if"]')).toContainText('13:00');
	await expect(clock(page, 'civil').locator('[data-column="reading"]')).toContainText('12:00');
	await expect(page.getByTestId('sky')).toHaveText(sky);
	await expect(page.getByTestId('readout')).toHaveText(readout);
	expect(page.url()).toBe(url);
});

test('the_curve_table_holds_both_sides_of_each_clock_change', async ({ page }) => {
	await panel(page).getByText('Solar noon on the first of each month').click();
	for (const day of ['2026-03-28', '2026-03-29', '2026-10-24', '2026-10-25']) await expect(panel(page).locator(`tr[data-date="${day}"]`)).toBeVisible();
});
