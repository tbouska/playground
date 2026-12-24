import { expect, test, type Page } from '@playwright/test';

test.beforeEach(async ({ page }) => {
	await page.clock.setFixedTime(new Date('2026-12-13T11:00:00Z'));
	await page.addInitScript(() => {
		if (!localStorage.getItem('solar-year:prefs')) localStorage.setItem('solar-year:prefs', '{"v":1,"lang":"en"}');
	});
});

const table = (page: Page) => page.getByTestId('event-table').locator('tbody').innerText();
const magnifier = (page: Page) => page.getByRole('checkbox', { name: 'Magnified shifts' });
const plot = (page: Page) => page.getByRole('img', { name: /^Plot of the shifts/ });
/** Distance of each sunrise point from the zero line, in drawing units. */
const offsets = (page: Page) =>
	plot(page).evaluate((svg) => {
		const zero = Number(svg.querySelector('[data-zero="rise"]')!.getAttribute('x1'));
		return [...svg.querySelectorAll('[data-point="rise"]')].map((p) => Number(p.getAttribute('data-x')) - zero);
	});
const open = async (page: Page) => {
	await page.goto('./light-time');
	await expect(page.getByTestId('event-table').locator('tbody tr')).toHaveCount(7);
};

test('the_magnifier_moves_only_the_plot', async ({ page }) => {
	await open(page);
	await expect(magnifier(page)).toBeChecked();
	await expect(page.getByTestId('scale')).toContainText('×10');
	const values = await table(page);
	const wide = await offsets(page);
	await magnifier(page).uncheck();
	await expect(page.getByTestId('scale')).toContainText('×1.');
	const actual = await offsets(page);
	expect(await table(page)).toBe(values);
	expect(actual).toHaveLength(7);
	expect(wide[0]).toBe(0);
	// Seven December days: the sunrise drifts later by minutes, drawn ten times as far when magnified.
	expect(actual[6]).toBeGreaterThan(0);
	expect(wide[6]).toBeCloseTo(actual[6] * 10, 6);
});

test('another_reference_day_moves_the_zero_and_the_minutes_of_the_table', async ({ page }) => {
	await open(page);
	const last = page.getByTestId('event-table').locator('tbody tr').last().locator('[data-column="sunrise-shift"]');
	await expect(last).toHaveText(/^\+[1-9] min$/);
	await page.getByLabel('Reference day').selectOption('2026-12-19');
	await expect(last).toHaveText('±0 min');
});

test('a_clock_change_is_not_a_solar_shift', async ({ page }) => {
	await open(page);
	await page.getByLabel('Date', { exact: true }).fill('2026-03-27');
	await page.getByRole('button', { name: 'Jump to date' }).click();
	await expect(page.getByTestId('event-table').locator('tbody tr').first()).toHaveAttribute('data-date', '2026-03-27');
	// 29 March moves the clocks an hour; the sunrise itself comes about 2 minutes earlier each day.
	for (const day of ['2026-03-29', '2026-03-30', '2026-04-02'])
		await expect(page.getByTestId('event-table').locator(`tbody tr[data-date="${day}"] [data-column="sunrise-shift"]`)).toHaveText(/^−([4-9]|1[0-4]) min$/);
});

test('the_plot_is_hidden_when_the_reference_has_no_sunrise', async ({ page }) => {
	await open(page);
	await page.getByLabel('Place', { exact: true }).selectOption('pole-north');
	await expect(page.getByText('so the shifts cannot be compared')).toBeVisible();
	await expect(plot(page)).toHaveCount(0);
	await expect(magnifier(page)).toHaveCount(0);
	await expect(page.getByTestId('event-table').locator('tbody [data-column="sunrise-shift"]')).toHaveCount(0);
});

test('the_series_breaks_where_a_day_has_no_sunrise', async ({ page }) => {
	await open(page);
	await page.getByLabel('Place', { exact: true }).selectOption('norway-tromso');
	// The polar night of Tromsø starts at the end of November: sunrises before it, none after.
	await page.getByLabel('Date', { exact: true }).fill('2026-11-22');
	await page.getByRole('button', { name: 'Jump to date' }).click();
	await expect(page.getByTestId('event-table').locator('tbody tr').first()).toHaveAttribute('data-date', '2026-11-22');
	const points = plot(page).locator('[data-point="rise"]');
	await expect.poll(() => points.count()).toBeGreaterThan(0);
	expect(await points.count()).toBeLessThan(7);
});
