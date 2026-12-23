import { expect, test, type Page } from '@playwright/test';

const INSTANT = Date.UTC(2026, 11, 13, 11, 0);
const link = (payload: object) => `#v1=${Buffer.from(JSON.stringify(payload)).toString('base64url')}`;
const read = (url: string) => JSON.parse(Buffer.from(new URL(url).hash.slice(4), 'base64url').toString());

/** Stops the app bundle, so only the prerendered page and boot.js run: the state at first paint. */
const blockApp = (page: Page) => page.route('**/_app/**/*.js', (route) => route.abort());
const storeEnglish = (page: Page) => page.addInitScript(() => {
	if (!localStorage.getItem('solar-year:prefs')) localStorage.setItem('solar-year:prefs', '{"v":1,"lang":"en"}');
});
const html = (page: Page) => page.locator('html');
const heading = (page: Page) => page.getByRole('heading', { level: 1 });

test('first_visit_is_czech', async ({ page }) => {
	await page.goto('./');
	await expect(heading(page)).toHaveText('Začátek');
	await expect(html(page)).toHaveAttribute('lang', 'cs');
});

for (const [name, open] of [
	['stored_english_preference', async (page: Page) => (await storeEnglish(page), './calendar')],
	['english_link', async () => `./calendar${link({ lang: 'en' })}`]
] as const) {
	test(`${name}_sets_english_before_mount`, async ({ page }) => {
		const url = await open(page);
		await blockApp(page);
		await page.goto(url);
		await expect(page.locator('main[aria-busy="true"]')).toBeAttached();
		await expect(html(page)).toHaveAttribute('lang', 'en');
	});

	test(`${name}_shows_no_czech_text`, async ({ page }) => {
		const url = await open(page);
		// Records every text the document ever holds, from the first parsed node on.
		await page.addInitScript(() => {
			const seen: string[] = ((window as unknown as { seen: string[] }).seen = []);
			new MutationObserver((records) => {
				for (const r of records) for (const node of [r.target, ...r.addedNodes]) if (node.parentElement?.tagName !== 'NOSCRIPT') seen.push(node.textContent ?? '');
			}).observe(document, { subtree: true, childList: true, characterData: true });
		});
		await page.goto(url);
		await expect(heading(page)).toHaveText('Proverb calendar');
		await expect(html(page)).toHaveAttribute('lang', 'en');
		const seen = await page.evaluate(() => (window as unknown as { seen: string[] }).seen.join('\n'));
		expect(seen).toContain('Proverb calendar');
		expect(seen).not.toContain('Kalendář pranostik');
		expect(seen).not.toContain('Začátek');
	});
}

test('choosing_the_language_of_a_link_stores_it', async ({ page }) => {
	await page.goto(`./calendar${link({ lang: 'en' })}`);
	await page.getByRole('button', { name: 'English' }).click();
	await page.goto('./fieldwork');
	await expect(heading(page)).toHaveText('Fieldwork');
});

test('switching_keeps_route_instant_and_focus',async ({ page }) => {
	await page.goto(`./calendar${link({ scenario: { instantUtcMs: INSTANT }, lang: 'cs' })}`);
	await expect(heading(page)).toHaveText('Kalendář pranostik');
	const english = page.getByRole('button', { name: 'English' });
	await english.focus();
	await page.keyboard.press('Enter');

	await expect(html(page)).toHaveAttribute('lang', 'en');
	await expect(heading(page)).toHaveText('Proverb calendar');
	await expect(page).toHaveTitle('Proverb calendar – Solar year');
	await expect(page.getByRole('status')).toHaveText('Proverb calendar');
	await expect(english).toBeFocused();
	expect(new URL(page.url()).pathname).toMatch(/\/calendar$/);
	expect(read(page.url())).toEqual({ scenario: { instantUtcMs: INSTANT }, lang: 'en' });

	// The choice survives a reload, on the link and without it.
	await page.reload();
	await expect(heading(page)).toHaveText('Proverb calendar');
	await page.goto('./fieldwork');
	await expect(heading(page)).toHaveText('Fieldwork');
});
