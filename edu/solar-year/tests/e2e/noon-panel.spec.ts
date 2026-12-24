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

const customPlace = async (page: Page, latitude: string, longitude: string, zone: string) => {
	await page.getByLabel('Place', { exact: true }).selectOption('custom');
	await page.getByLabel(/^Latitude/).fill(latitude);
	await page.getByLabel(/^Longitude/).fill(longitude);
	await page.getByLabel('Time zone of the place').selectOption(zone);
	await page.getByRole('button', { name: 'Use this place' }).click();
};

test('a_noon_near_midnight_reads_as_one_short_span', async ({ page }) => {
	await customPlace(page, '50', '14.4', 'civil:Pacific/Auckland');
	await expect(panel(page)).toContainText('On the chosen clock');
	await expect(panel(page)).not.toContainText('between 00:00 and 23:59');
});

test('a_half_hour_clock_change_is_listed', async ({ page }) => {
	await customPlace(page, '-31.5', '159', 'civil:Australia/Lord_Howe');
	await panel(page).getByText('Solar noon on the first of each month').click();
	await expect(panel(page).locator('tr[data-date="2026-10-04"]')).toBeVisible();
});

const openChanged = async (page: Page, change: (link: any) => void) => {
	await page.getByRole('button', { name: '10 minutes later' }).click();
	await expect(page).toHaveURL(/#v1=/);
	const link = JSON.parse(Buffer.from(new URL(page.url()).hash.slice(4), 'base64url').toString());
	change(link);
	await page.goto('about:blank');
	await page.goto(`./light-time#v1=${Buffer.from(JSON.stringify(link)).toString('base64url')}`);
};

test('a_year_that_cannot_be_computed_says_why', async ({ page }) => {
	await openChanged(page, (link) => (link.scenario.instantUtcMs = Date.UTC(2050, 11, 31, 23, 30)));
	await expect(panel(page).getByRole('alert')).toContainText('2000 to 2050');
	await expect(page.getByTestId('site-comparison').getByRole('alert')).toContainText('2000 to 2050');
});

test('a_custom_comparison_place_can_be_used_from_a_universal_time_view', async ({ page }) => {
	await openChanged(page, (link) => {
		link.scenario.clock = link.view.rowClock = { kind: 'earth-utc' };
		link.view.compare = [{ kind: 'custom', bodyId: 'earth', datumId: 'wgs84', latitudeDeg: 10, longitudeEastDeg: 20, heightM: 0 }];
	});
	await page.getByRole('button', { name: 'Use this observer: Custom place' }).click();
	await expect(page.getByLabel('Place', { exact: true })).toHaveValue('custom');
});
