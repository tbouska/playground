import { expect, test, type Page } from '@playwright/test';

test.beforeEach(async ({ page }) => {
	await page.clock.setFixedTime(new Date('2026-12-13T11:00:00Z'));
	await page.addInitScript(() => localStorage.setItem('solar-year:prefs', '{"v":1,"lang":"en"}'));
	await page.goto('./light-time');
});

const shadow = (page: Page) => page.getByTestId('shadow');
const jump = async (page: Page, time: string) => {
	await page.getByLabel(/^Time \(/).fill(time);
	await page.getByRole('button', { name: 'Jump to date' }).click();
};

test('the_noon_shadow_matches_the_reference_altitude', async ({ page }) => {
	await page.getByRole('button', { name: 'Find solar noon' }).click();
	// Horizons altitude at Příbram, 13 December 2026 10:58 UTC: 17.146°, so 1 / tan = 3.24 m, pointing north.
	await expect(shadow(page)).toContainText('3.24 m');
	await expect(shadow(page)).toContainText(/bearing (0|359)°/);
	await page.getByLabel('Gnomon height (metres)').fill('2');
	await expect(shadow(page)).toContainText('6.48 m');
	await page.getByLabel('Gnomon height (metres)').fill('-1');
	await expect(page.getByTestId('sundial').getByRole('alert')).toContainText('above 0');
});

test('below_the_horizon_and_night_give_their_reasons', async ({ page }) => {
	await jump(page, '16:20'); // between sunset 16:03 and the end of civil twilight 16:41
	await expect(shadow(page)).toHaveText('No shadow: the Sun is at or below the horizon.');
	await jump(page, '23:00');
	await expect(shadow(page)).toHaveText('No shadow: it is night.');
});

test('a_sun_straight_overhead_gives_no_shadow_direction', async ({ page }) => {
	await page.getByRole('button', { name: '10 minutes later' }).click();
	await expect(page).toHaveURL(/#v1=/);
	const link = JSON.parse(Buffer.from(new URL(page.url()).hash.slice(4), 'base64url').toString());
	// The upper transit on the Greenwich meridian on 15 April 2026, at the latitude equal to the Sun's declination then.
	link.scenario.instantUtcMs = 1776254400365;
	link.scenario.observer = { kind: 'custom', bodyId: 'earth', datumId: 'wgs84', latitudeDeg: 9.871168247259071, longitudeEastDeg: 0, heightM: 0 };
	link.scenario.clock = link.view.rowClock = { kind: 'fixed-offset', offsetMinutes: 0 };
	link.view.fromDate = '2026-04-15';
	await page.goto('about:blank');
	await page.goto(`./light-time#v1=${Buffer.from(JSON.stringify(link)).toString('base64url')}`);
	await expect(shadow(page)).toHaveText('No shadow direction: the Sun is straight overhead.');
});

test('the_exclusions_and_the_safety_note_are_shown', async ({ page }) => {
	await expect(page.getByTestId('sundial')).toContainText('slope, clouds and terrain');
	await expect(page.getByTestId('sundial')).toContainText('Never look directly at the Sun.');
});

test('at_a_pole_the_bearing_is_from_the_reference_meridian', async ({ page }) => {
	await page.getByLabel('Place', { exact: true }).selectOption('pole-north');
	await page.getByLabel('Date', { exact: true }).fill('2026-06-21');
	await page.getByRole('button', { name: 'Jump to date' }).click();
	await expect(shadow(page)).toContainText('from the reference meridian');
	await expect(shadow(page)).not.toContainText('north');
});
