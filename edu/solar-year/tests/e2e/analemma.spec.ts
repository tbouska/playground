import { expect, test, type Page } from '@playwright/test';

test.beforeEach(async ({ page }) => {
	await page.clock.setFixedTime(new Date('2026-12-13T11:00:00Z'));
	await page.addInitScript(() => localStorage.setItem('solar-year:prefs', '{"v":1,"lang":"en"}'));
	await page.goto('./light-time');
});

const marked = (page: Page) => page.getByTestId('marked');

test('the_marked_point_is_the_selected_date_and_the_time_difference_is_named', async ({ page }) => {
	await expect(marked(page)).toHaveAttribute('data-date', '2026-12-13');
	// 12:00 in Prague is 11:56 local mean solar time at Příbram.
	await expect(page.getByTestId('marked-text')).toContainText('differs from the sampling time by −4 min');
	await page.getByRole('button', { name: 'Next day' }).click();
	await expect(marked(page)).toHaveAttribute('data-date', '2026-12-14');
});

test('a_teaching_model_is_labeled_and_drives_the_other_figures', async ({ page }) => {
	await expect(page.getByTestId('teaching-banner')).toHaveCount(0);
	const before = await marked(page).getAttribute('cx');
	const table = page.getByTestId('event-table').locator('tbody');
	const realTimes = await table.innerText();
	await page.getByLabel('Sun model').selectOption('circular-zero-tilt');
	await expect(page.getByTestId('teaching-banner')).toContainText('not from the real world');
	// No tilt and no eccentricity: the point sits where both axes cross.
	await expect(marked(page)).toHaveAttribute('cx', /^(159\.99|160)/);
	await expect(marked(page)).toHaveAttribute('cy', /^(119\.99|120)/);
	expect(before).not.toBe(await marked(page).getAttribute('cx'));
	await expect(table).not.toHaveText(realTimes, { useInnerText: true });
});

test('points_below_the_horizon_are_marked_invisible', async ({ page }) => {
	await page.getByLabel('Place', { exact: true }).selectOption('norway-tromso');
	const section = page.getByTestId('analemma');
	await expect(section.locator('[data-visible="false"]').first()).toBeAttached();
	await expect(section).toContainText(/\d+ points are below the horizon/);
});

test('the_teaching_label_stays_while_its_figures_are_still_on_screen', async ({ page }) => {
	await page.addInitScript(() => {
		const post = Worker.prototype.postMessage;
		Worker.prototype.postMessage = function (this: Worker, message: unknown) {
			setTimeout(() => post.call(this, message), (window as unknown as { delayMs?: number }).delayMs ?? 0);
		} as typeof post;
	});
	await page.reload();
	await page.getByLabel('Sun model').selectOption('circular');
	await expect(page.getByTestId('teaching-banner')).toBeVisible();
	await page.evaluate(() => ((window as unknown as { delayMs: number }).delayMs = 1500));
	await page.getByLabel('Sun model').selectOption('real');
	await expect(page.getByTestId('updating')).toHaveText('Updating');
	expect(await page.getByTestId('teaching-banner').count()).toBe(1);
	await expect(page.getByTestId('teaching-banner')).toHaveCount(0);
});
