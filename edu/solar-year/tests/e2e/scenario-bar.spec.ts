import { expect, test, type Page } from '@playwright/test';

// Pinned, so "now" and every default are the same on each run: 13 December 2026, 12:00 in Prague.
test.beforeEach(async ({ page }) => {
	await page.clock.setFixedTime(new Date('2026-12-13T11:00:00Z'));
	await page.addInitScript(() => {
		if (!localStorage.getItem('solar-year:prefs')) localStorage.setItem('solar-year:prefs', '{"v":1,"lang":"en"}');
	});
});

const readout = (page: Page) => page.getByTestId('readout');
const date = (page: Page) => page.getByLabel('Date', { exact: true });
const time = (page: Page) => page.getByLabel(/^Time \(/);
const jump = async (page: Page, d: string, t: string) => {
	await date(page).fill(d);
	await time(page).fill(t);
	await page.getByRole('button', { name: 'Jump to date' }).click();
};
const open = async (page: Page) => {
	await page.goto('./light-time');
	await expect(readout(page)).toContainText('12:00');
};

test('a_real_worker_answers_under_the_content_security_policy', async ({ page }) => {
	const errors: string[] = [];
	page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
	const worker = page.waitForEvent('worker');
	await open(page);
	expect((await worker).url()).toContain('/_app/');
	await expect(page.locator('main')).toHaveAttribute('data-transport', 'worker');
	await expect(readout(page)).toHaveText('13 December 2026, 12:00 (Europe/Prague, UTC+01:00)');
	expect(errors).toEqual([]);
});

test('a_time_the_clocks_skip_waits_for_a_choice', async ({ page }) => {
	await open(page);
	await jump(page, '2026-03-29', '02:30');
	await expect(page.getByRole('alert')).toContainText('does not exist');
	expect(page.url()).not.toContain('#');
	await page.getByRole('button', { name: 'Use 03:00' }).click();
	await expect(readout(page)).toContainText('29 March 2026, 03:00');
});

test('a_time_shown_twice_offers_both_offsets', async ({ page }) => {
	await open(page);
	await jump(page, '2026-10-25', '02:30');
	await expect(page.getByRole('button', { name: '02:30 (UTC+02:00)' })).toBeVisible();
	await expect(page.getByRole('button', { name: '02:30 (UTC+01:00)' })).toBeVisible();
	await expect(readout(page)).toContainText('13 December');
	await page.getByRole('button', { name: '02:30 (UTC+01:00)' }).click();
	await expect(readout(page)).toHaveText('25 October 2026, 02:30 (Europe/Prague, UTC+01:00)');
});

test('a_prompt_goes_away_when_the_clock_changes', async ({ page }) => {
	await open(page);
	await jump(page, '2026-10-25', '02:30');
	await expect(page.getByRole('alert')).toContainText('happens twice');
	await page.getByLabel('Clock', { exact: true }).selectOption('civil:America/New_York');
	await expect(page.getByRole('alert')).toHaveCount(0);
});

test('a_crashed_worker_is_replaced_by_the_main_thread', async ({ page }) => {
	await page.addInitScript(() => {
		window.Worker = class extends Worker {
			postMessage() {
				this.dispatchEvent(new ErrorEvent('error', { message: 'crashed' }));
			}
		};
	});
	await page.goto('./light-time');
	await expect(page.locator('main')).toHaveAttribute('data-transport', 'inline');
	await expect(page.getByTestId('event-table').locator('tbody tr')).toHaveCount(7);
});

test('find_solar_noon_lands_on_the_transit', async ({ page }) => {
	await open(page);
	await page.getByRole('button', { name: 'Find solar noon' }).click();
	// USNO upper transit at Příbram on 13 December 2026: 11:58 CET.
	await expect(readout(page)).toContainText('11:58');
	await page.getByLabel('Clock', { exact: true }).selectOption('apparent-solar');
	await expect(readout(page)).toContainText('12:00 (Apparent solar time');
	await page.getByRole('button', { name: 'Set clock to 12:00' }).click();
	await expect(time(page)).toHaveValue('12:00');
});

test('a_time_zone_change_keeps_the_instant', async ({ page }) => {
	await open(page);
	await page.getByLabel('Clock', { exact: true }).selectOption('civil:America/New_York');
	await expect(readout(page)).toHaveText('13 December 2026, 06:00 (America/New_York, UTC−05:00)');
});

test('back_after_a_slider_restores_the_committed_selection', async ({ page }) => {
	await open(page);
	await jump(page, '2026-12-20', '08:00');
	await expect(readout(page)).toContainText('20 December 2026, 08:00');
	const entries = await page.evaluate(() => history.length);
	const slider = page.getByLabel('Time of day');
	await slider.focus();
	for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowRight');
	await expect(readout(page)).toContainText('08:20');
	await slider.blur();
	expect(await page.evaluate(() => history.length)).toBe(entries + 1);
	await page.goBack();
	await expect(readout(page)).toContainText('20 December 2026, 08:00');
	await page.goForward();
	await expect(readout(page)).toContainText('20 December 2026, 08:20');
	await page.goBack();
	await page.goBack();
	await expect(readout(page)).toContainText('13 December 2026, 12:00');
});

test('a_custom_place_needs_a_zone_and_reads_a_decimal_number', async ({ page }) => {
	await open(page);
	await page.getByLabel('Place', { exact: true }).selectOption('custom');
	await page.getByLabel(/^Latitude/).fill('49.2');
	await page.getByLabel(/^Longitude/).fill('16,6');
	await page.getByRole('button', { name: 'Use this place' }).click();
	await expect(page.getByRole('alert')).toContainText('Choose a time zone');
	await page.getByLabel('Time zone of the place').selectOption('civil:Europe/Prague');
	await page.getByRole('button', { name: 'Use this place' }).click();
	await expect(page).toHaveURL(/#v1=/);
	const link = JSON.parse(Buffer.from(new URL(page.url()).hash.slice(4), 'base64url').toString());
	expect(link.scenario.observer).toMatchObject({ kind: 'custom', latitudeDeg: 49.2, longitudeEastDeg: 16.6 });
});

test('a_delayed_answer_keeps_the_figures_and_says_updating', async ({ page }) => {
	await page.addInitScript(() => {
		const post = Worker.prototype.postMessage;
		Worker.prototype.postMessage = function (this: Worker, message: unknown) {
			const delay = (window as unknown as { delayMs?: number }).delayMs ?? 0;
			setTimeout(() => post.call(this, message), delay);
		} as typeof post;
	});
	await open(page);
	await expect(page.getByTestId('updating')).toHaveText('');
	await page.evaluate(() => ((window as unknown as { delayMs: number }).delayMs = 1500));
	await page.getByRole('button', { name: '10 minutes later' }).click();
	await expect(page.getByTestId('updating')).toHaveText('Updating');
	await expect(readout(page)).toContainText('12:00');
	await expect(readout(page)).toContainText('12:10');
	await expect(page.getByTestId('updating')).toHaveText('');
});

test('a_link_with_an_unknown_place_is_refused', async ({ page }) => {
	await open(page);
	await page.getByRole('button', { name: '10 minutes later' }).click();
	await expect(page).toHaveURL(/#v1=/);
	const payload = JSON.parse(Buffer.from(new URL(page.url()).hash.slice(4), 'base64url').toString());
	payload.scenario.observer.siteId = 'atlantis';
	await page.goto('about:blank');
	await page.goto(`./light-time#v1=${Buffer.from(JSON.stringify(payload)).toString('base64url')}`);
	await expect(page.getByRole('alert')).toContainText('could not be read');
	await expect(page.getByLabel('Place', { exact: true })).toHaveValue('pribram');
});
