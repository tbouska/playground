import { expect, test, type Page } from '@playwright/test';

test.beforeEach(async ({ page }) => {
	await page.clock.setFixedTime(new Date('2026-12-13T11:00:00Z'));
	await page.addInitScript(() => {
		if (!localStorage.getItem('solar-year:prefs')) localStorage.setItem('solar-year:prefs', '{"v":1,"lang":"en"}');
		// Keeps what the worker answered, so the table can be compared with the bundle itself.
		const Real = window.Worker;
		window.Worker = class extends Real {
			constructor(url: string | URL, options?: WorkerOptions) {
				super(url, options);
				this.addEventListener('message', (e) => {
					const res = e.data.res;
					if (res.bundle?.rows && !res.partial) (window as unknown as { bundle: unknown }).bundle = res.bundle;
				});
			}
		};
	});
});

const days = (page: Page) => page.locator('button.day');
const tableRows = (page: Page) => page.getByTestId('event-table').locator('tbody tr');
const open = async (page: Page) => {
	await page.goto('./light-time');
	await expect(tableRows(page)).toHaveCount(7);
};

test('rows_are_walked_and_selected_with_the_keyboard_alone', async ({ page }) => {
	await open(page);
	await days(page).first().focus();
	await page.keyboard.press('ArrowDown');
	await page.keyboard.press('ArrowDown');
	await expect(days(page).nth(2)).toBeFocused();
	const details = page.getByTestId('row-details');
	await expect(details).toContainText('15 December 2026');
	await expect(details).toContainText('Sunrise 07:5');
	await expect(details).toContainText('Change from the previous day: −');
	await page.keyboard.press('Enter');
	await expect(page.getByTestId('readout')).toContainText('15 December 2026, 12:00');
	// The tab stop stays on the walked row, and the event buttons come after the rows.
	await page.keyboard.press('End');
	await expect(days(page).nth(6)).toBeFocused();
	await page.keyboard.press('Tab');
	await expect(details.getByRole('button').first()).toBeFocused();
});

test('the_table_holds_the_values_of_the_bundle', async ({ page }) => {
	await open(page);
	const expected = await page.evaluate(() => {
		type E = { category: string; threshold?: string; direction: string; instantUtcMs: number };
		const bundle = (window as unknown as { bundle: { rows: { label: string; daylightS: number; events: E[] }[] } }).bundle;
		// 13 to 19 December is winter time in Prague: UTC+1.
		const hhmm = (ms: number) => new Date(Math.round(ms / 60_000) * 60_000 + 3_600_000).toISOString().slice(11, 16);
		return bundle.rows.map((r) => {
			const rise = r.events.find((e) => e.category === 'crossing' && e.threshold === 'rise-set' && e.direction === 'ascending')!;
			const set = r.events.find((e) => e.category === 'crossing' && e.threshold === 'rise-set' && e.direction === 'descending')!;
			const minutes = Math.round(r.daylightS / 60);
			return { date: r.label, sunrise: hhmm(rise.instantUtcMs), sunset: hhmm(set.instantUtcMs), daylight: `${Math.floor(minutes / 60)} h ${minutes % 60} min` };
		});
	});
	const shown = await tableRows(page).evaluateAll((rows) =>
		rows.map((r) => {
			const cell = (c: string) => r.querySelector(`[data-column="${c}"]`)!.textContent;
			return { date: r.getAttribute('data-date'), sunrise: cell('sunrise'), sunset: cell('sunset'), daylight: cell('daylight') };
		})
	);
	expect(shown).toEqual(expected);
});

test('a_25_hour_day_is_labelled_with_the_repeated_hour', async ({ page }) => {
	await open(page);
	await page.getByLabel('Date', { exact: true }).fill('2026-10-25');
	await page.getByRole('button', { name: 'Jump to date' }).click();
	await expect(tableRows(page).first()).toContainText('A 25 h day: the clocks show 02:00–03:00 twice (UTC+02:00 → UTC+01:00).');
	await expect(page.locator('p.note')).toContainText('25 h day');
});

test('the_year_is_summed_up_and_shown_page_by_page', async ({ page }) => {
	await open(page);
	await page.getByRole('button', { name: 'Whole year' }).click();
	await expect(page.getByText('Page 1 of 10')).toBeVisible();
	await expect(tableRows(page)).toHaveCount(37);
	await expect(tableRows(page).first()).toHaveAttribute('data-date', '2026-01-01');
	await expect(page.getByTestId('summary')).toContainText('Shortest daylight');
	await expect(page.getByTestId('summary')).toContainText(/December 2026/);
	await page.getByRole('button', { name: 'Next page' }).click();
	await expect(tableRows(page).first()).toHaveAttribute('data-date', '2026-02-07');
	// Selecting a day on a later page stays on that page.
	await days(page).nth(1).click();
	await expect(page.getByTestId('readout')).toContainText('8 February 2026');
	await expect(page.getByText('Page 2 of 10')).toBeVisible();
});

test('a_year_without_a_worker_says_so_and_can_be_left', async ({ page }) => {
	await page.addInitScript(() => Object.defineProperty(window, 'Worker', { value: undefined }));
	await page.goto('./light-time');
	await expect(page.locator('main')).toHaveAttribute('data-transport', 'inline');
	await expect(tableRows(page)).toHaveCount(7);
	await page.getByRole('button', { name: 'Whole year' }).click();
	await expect(page.getByRole('alert')).toContainText('at most 120 days');
	await page.getByRole('button', { name: '7 days' }).click();
	await expect(tableRows(page)).toHaveCount(7);
});

test('a_fixed_offset_table_names_its_offset', async ({ page }) => {
	await open(page);
	await page.getByLabel('Place', { exact: true }).selectOption('meridian-15e');
	await page.getByLabel('Clock', { exact: true }).selectOption('fixed:60');
	await expect(page.getByTestId('event-table').locator('caption')).toHaveText('Times on the UTC+01:00 clock');
});

test('the_lesson_window_runs_from_1_december_to_6_january', async ({ page }) => {
	await open(page);
	await page.getByRole('button', { name: /^Around St Lucy/ }).click();
	await expect(tableRows(page)).toHaveCount(37);
	await expect(tableRows(page).first()).toHaveAttribute('data-date', '2026-12-01');
	await expect(tableRows(page).last()).toHaveAttribute('data-date', '2027-01-06');
});
