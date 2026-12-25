import { expect, test } from '@playwright/test';

const screens = {
	cs: { calendar: 'Kalendář pranostik', 'light-time': 'Světlo a čas', 'world-lab': 'Laboratoř světů', fieldwork: 'Pozorování venku', missing: 'V této verzi ještě není' },
	en: { calendar: 'Proverb calendar', 'light-time': 'Light & Time', 'world-lab': 'World Lab', fieldwork: 'Fieldwork', missing: 'Not in this release' }
};

for (const lang of ['cs', 'en'] as const) {
	const w = screens[lang];

	test(`all_four_destinations_keep_the_language_switch_in_${lang}`, async ({ page }) => {
		await page.goto('./');
		if (lang === 'en') await page.getByRole('button', { name: 'English' }).click();
		for (const route of ['calendar', 'light-time', 'world-lab', 'fieldwork'] as const) {
			await page.locator('header nav').getByRole('link', { name: w[route], exact: true }).click();
			await expect(page.getByRole('heading', { level: 1 })).toHaveText(w[route]);
			await expect(page.getByRole('button', { name: 'Čeština' })).toBeVisible();
			await expect(page.locator(`main[data-route="${route}"]`)).toBeVisible();
			if (route === 'world-lab' || route === 'fieldwork') await expect(page.getByRole('heading', { level: 2 })).toHaveText(w.missing);
			// A direct visit or refresh serves the same route.
			const response = await page.reload();
			expect(response?.status()).toBe(200);
			await expect(page.getByRole('heading', { level: 1 })).toHaveText(w[route]);
		}
	});
}

test('the_start_screen_offers_the_proverb_and_the_lab', async ({ page }) => {
	await page.goto('./');
	await page.getByRole('link', { name: 'Vydat se za pranostikou' }).click();
	await expect(page).toHaveURL(/\/calendar$/);
	await page.goBack();
	await page.getByRole('link', { name: 'Otevřít laboratoř' }).click();
	await expect(page).toHaveURL(/\/light-time/);
});

test('the_link_to_the_screen_on_show_keeps_the_scenario', async ({ page }) => {
	await page.goto('./light-time');
	await page.getByRole('button', { name: 'Následující den' }).click();
	await expect(page).toHaveURL(/#v1=/);
	const link = new URL(page.url()).hash;
	await page.locator('header nav').getByRole('link', { name: 'Světlo a čas' }).click();
	await expect(page).toHaveURL(new RegExp(link));
});

test('a_refused_link_is_forgotten_when_the_lesson_opens_the_lab', async ({ page }) => {
	await page.goto('./light-time#v1=broken');
	await expect(page.getByRole('alert')).toContainText('Odkaz nelze přečíst');
	await page.locator('header nav').getByRole('link', { name: 'Kalendář pranostik' }).click();
	await page.getByRole('button', { name: 'Vyzkoušet v laboratoři' }).click();
	await expect(page.getByTestId('summary')).toBeVisible();
	await expect(page.getByRole('alert')).toHaveCount(0);
});

test('coming_back_to_the_lab_keeps_the_link', async ({ page }) => {
	await page.goto('./light-time');
	await page.getByRole('button', { name: 'Následující den' }).click();
	await expect(page).toHaveURL(/#v1=/);
	const link = new URL(page.url()).hash;
	await page.locator('header nav').getByRole('link', { name: 'Kalendář pranostik' }).click();
	await page.locator('header nav').getByRole('link', { name: 'Světlo a čas' }).click();
	await expect(page).toHaveURL(new RegExp(link));
});
