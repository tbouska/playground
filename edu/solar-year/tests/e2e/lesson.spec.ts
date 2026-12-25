import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

const VERSE = 'Svatá Lucie noci upije, ale dne nepřidá.';
const read = (url: string) => JSON.parse(Buffer.from(new URL(url).hash.slice(4), 'base64url').toString());

const words = {
	cs: { next: 'Pokračovat', finish: 'Dokončit lekci', test: 'Vyzkoušet v laboratoři', candidate: 'předběžné znění', year: 'Rok, jehož prosinec chcete ověřit' },
	en: { next: 'Continue', finish: 'Finish the lesson', test: 'Test in the lab', candidate: 'candidate wording', year: 'Year of the December to test' }
};

async function open(page: Page, lang: 'cs' | 'en') {
	await page.goto('./calendar');
	if (lang === 'en') await page.getByRole('button', { name: 'English' }).click();
}

for (const lang of ['cs', 'en'] as const) {
	const w = words[lang];

	test(`six_steps_without_a_prediction_in_${lang}`, async ({ page }) => {
		await open(page, lang);
		await expect(page.getByTestId('verse')).toHaveText(VERSE);
		await expect(page.getByTestId('verse')).toHaveAttribute('lang', 'cs');
		await expect(page.getByTestId('verse-review')).toHaveText(w.candidate);
		if (lang === 'en') await expect(page.getByTestId('sense-review')).toHaveText(w.candidate);
		else await expect(page.getByTestId('sense')).toHaveCount(0);

		for (const step of ['ask', 'observe', 'vary', 'explain', 'transfer']) {
			await expect(page.locator(`[data-step="${step}"]`)).toBeVisible();
			await page.getByRole('button', { name: w.next }).click();
		}
		await expect(page.locator('[data-step="reflect"]')).toBeVisible();
		await page.getByRole('button', { name: w.finish }).click();
		await expect(page.getByTestId('done')).toBeVisible();
		await page.reload();
		await expect(page.getByTestId('done')).toBeVisible();
	});

	test(`test_in_the_lab_opens_the_window_and_back_returns_in_${lang}`, async ({ page }) => {
		await open(page, lang);
		await page.getByLabel(w.year).selectOption('2031');
		await page.getByRole('button', { name: w.test }).click();
		await expect(page).toHaveURL(/light-time#v1=/);
		const { scenario, view } = read(page.url());
		expect(view).toMatchObject({ fromDate: '2031-12-01', days: 37 });
		expect(scenario.observer).toEqual({ kind: 'preset', siteId: 'pribram' });
		expect(scenario.instantUtcMs).toBe(Date.UTC(2031, 11, 13, 11));
		await expect(page.locator('.line[data-date="2031-12-13"]')).toBeVisible();

		await page.goBack();
		await expect(page).toHaveURL(/\/calendar$/);
		await expect(page.getByTestId('verse')).toBeVisible();
	});
}

test('a_later_step_opens_its_own_places_and_keeps_the_step', async ({ page }) => {
	await open(page, 'en');
	await page.getByRole('button', { name: 'Change one variable' }).click();
	await page.getByRole('button', { name: 'Open this step in the lab' }).click();
	await expect(page).toHaveURL(/light-time#v1=/);
	expect(read(page.url()).view.compare.map((o: { siteId: string }) => o.siteId)).toEqual(['norway-tromso', 'equator', 'australia-melbourne']);
	await page.locator('header nav').getByRole('link', { name: 'Proverb calendar' }).click();
	await expect(page.locator('[data-step="vary"]')).toBeVisible();
});

test('the_lab_finds_the_dates_the_lesson_claims', async ({ page }) => {
	await open(page, 'en');
	await page.getByLabel(words.en.year).selectOption('2026');
	await page.getByRole('button', { name: words.en.test }).click();
	const found = (label: string) => page.getByTestId('summary').locator('div').filter({ hasText: label }).locator('dd');
	await expect(found('Earliest sunset')).toContainText(/1[12] December/);
	await expect(found('Latest sunrise')).toContainText(/31 December|1 January/);
	await expect(found('Shortest daylight')).toContainText(/2[12] December/);
});

test('reset_of_settings_shows_at_once', async ({ page }) => {
	await open(page, 'en');
	await page.getByRole('button', { name: 'Reset language and display settings' }).click();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Kalendář pranostik');
	await expect(page.locator('html')).toHaveAttribute('lang', 'cs');
});

test('claims_are_tagged_and_their_sources_are_in_the_app', async ({ page }) => {
	await open(page, 'en');
	await expect(page.locator('[data-claim="st-lucy-origin"]')).toContainText('(unresolved)');
	await expect(page.locator('[data-claim="st-lucy-printed"]')).toContainText('(documented)');
	const source = page.locator('[data-claim="st-lucy-printed"] [data-source="celakovsky-1852"]');
	await expect(source).toContainText('Page 456');
	await expect(source).toContainText('License: Public domain');
});

test('refused_storage_offers_the_export', async ({ page }) => {
	await page.addInitScript(() => {
		IDBFactory.prototype.open = () => {
			throw new DOMException('blocked', 'SecurityError');
		};
	});
	await open(page, 'en');
	await page.getByRole('button', { name: 'Reflect' }).click();
	await page.getByRole('button', { name: 'Finish the lesson' }).click();
	await expect(page.getByRole('alert')).toContainText('could not save');
	const download = page.waitForEvent('download');
	await page.getByRole('button', { name: 'Export lesson progress' }).click();
	const path = await (await download).path();
	expect(JSON.parse(readFileSync(path, 'utf8')).lessonProgress[0].lessonId).toBe('st-lucy');
});

test('reset_of_progress_keeps_the_language', async ({ page }) => {
	await open(page, 'en');
	await page.getByRole('button', { name: 'Reflect' }).click();
	await page.getByRole('button', { name: 'Finish the lesson' }).click();
	await expect(page.getByTestId('done')).toBeVisible();
	await page.getByRole('button', { name: 'Reset lesson progress' }).click();
	await expect(page.getByTestId('done')).toHaveCount(0);
	await page.reload();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Proverb calendar');
	await expect(page.getByTestId('done')).toHaveCount(0);
});
