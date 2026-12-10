import { expect, type Page, test } from '@playwright/test';

// Every test gets a fresh browser context, so storage starts empty.
async function english(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: 'English' }).click();
}
const textBox = (page: Page) => page.getByLabel('Paste a listing or describe the home');
const check = (page: Page) => page.getByRole('button', { exact: true, name: 'Check' }).click();
const field = (page: Page, name: string) => page.getByRole('combobox', { name });
const result = (page: Page) => page.getByTestId('result');
const verdict = (page: Page) => result(page).getByRole('heading', { level: 2 });
const map = (page: Page) => page.getByTestId('map');

async function checkText(page: Page, text: string) {
  await textBox(page).fill(text);
  await check(page);
}
async function pickCity(page: Page, name: string) {
  await field(page, 'City').click();
  await page.getByRole('option', { exact: true, name }).click();
}

test('verdict follows the asking price: none, below, within, above', async ({ page }) => {
  await english(page);
  await pickCity(page, 'Haifa');
  await check(page);
  await expect(verdict(page)).toHaveText('No asking price');

  const price = page.getByLabel('Asking price (₪)');
  // The printed average is within the range by definition. It is also not a round number, which Check must accept.
  const average = await result(page).getByLabel('Price range').locator('strong').first().innerText();
  for (const [value, expected] of [
    ['200000', /^Below the range \(-\d+%\)$/],
    [average.replace(/\D/g, ''), /^Within the range/],
    ['50000000', /^Above the range \(\+\d+%\)$/],
  ] as const) {
    await price.fill(value);
    await check(page);
    await expect(verdict(page)).toHaveText(expected);
  }
});

test('partial text: says what was not recognized and that the model is off', async ({ page }) => {
  await english(page);
  await checkText(page, '4 rooms in Haifa');
  await expect(result(page)).toContainText('Recognized by rules');
  await expect(result(page)).toContainText('Not recognized: neighborhood, price');
  await expect(result(page)).toContainText('The language model is unavailable');
});

test('text with no city explains what to do and shows no verdict', async ({ page }) => {
  await english(page);
  await checkText(page, 'a lovely bright home');
  await expect(result(page)).toContainText('No city recognized');
  await expect(verdict(page)).toHaveCount(0);
});

test('switching language redraws the answer in that language', async ({ page }) => {
  await english(page);
  await checkText(page, '4 rooms in Haifa, 2.5M');
  await expect(result(page).locator('blockquote')).toContainText('range');
  await page.getByRole('button', { name: 'עברית' }).click();
  await expect(result(page).locator('blockquote')).toContainText('חדרים');
  await expect(result(page)).toContainText('רמת העיר');
});

test('trend: chart tooltip, and the table view', async ({ page }) => {
  await english(page);
  await checkText(page, '4 rooms in Haifa, 2.5M');
  const trend = result(page).locator('figure');
  const chart = trend.getByLabel('Average deal price by quarter (index-adjusted)').first();
  await chart.hover();
  await expect(page.getByText(/^Nominal:/)).toBeVisible();

  const toggle = trend.getByRole('button', { name: 'Table' });
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await expect(trend.getByRole('columnheader')).toHaveText(['Quarter', 'Nominal', 'Adjusted']);
  expect(await trend.getByRole('row').count()).toBeGreaterThan(2);
  await toggle.click();
  await expect(trend.getByRole('table')).toHaveCount(0);
});

test('the unverified sample is shown beside the result', async ({ page }) => {
  await english(page);
  await checkText(page, '3 rooms in Givatayim, 3M');
  await expect(result(page)).toContainText('Madlan sample comparison');
  await expect(result(page)).toContainText('not used in the calculation');
});

/** Holds requests to `url` until release(); with firstOnly, later ones pass straight through. */
async function hold(page: Page, url: string, firstOnly = false) {
  let release = () => {};
  const held = new Promise<void>((r) => (release = r));
  let first = true;
  await page.route(url, async (route) => {
    if (first || !firstOnly) await held;
    first = false;
    await route.continue();
  });
  return release;
}

test('Check is busy while the answer is on its way', async ({ page }) => {
  const release = await hold(page, '**/api/check');
  await english(page);
  await checkText(page, '4 rooms in Haifa');
  await expect(page.getByRole('button', { name: 'Checking…' })).toBeDisabled();
  release();
  await expect(result(page)).toBeVisible();
  await expect(page.getByRole('button', { exact: true, name: 'Check' })).toBeEnabled();
});

test('switching language while a check is running answers in the new language', async ({ page }) => {
  const release = await hold(page, '**/api/check', true);
  await english(page);
  await checkText(page, '4 rooms in Haifa, 2.5M');
  await expect(page.getByRole('button', { name: 'Checking…' })).toBeDisabled();
  await page.getByRole('button', { name: 'עברית' }).click();
  release();
  await expect(result(page).locator('blockquote')).toContainText('חדרים');
});

test('a field edited while a check is running keeps the edit', async ({ page }) => {
  const release = await hold(page, '**/api/check', true);
  await english(page);
  await checkText(page, '4 rooms in Haifa');
  await expect(page.getByRole('button', { name: 'Checking…' })).toBeDisabled();
  await page.getByLabel('Rooms').fill('5');
  release();
  await expect(result(page)).toBeVisible();
  await expect(page.getByLabel('Rooms')).toHaveValue('5');
  // The box is written from the form state, so it shows whether the answer overwrote the edit.
  await expect(textBox(page)).toHaveValue(/^5 rooms, Haifa/);
});

test('a city picked while a check is running is not moved back by the answer', async ({ page }) => {
  const release = await hold(page, '**/api/check', true);
  await english(page);
  await checkText(page, '4 rooms in Haifa');
  await expect(page.getByRole('button', { name: 'Checking…' })).toBeDisabled();
  await pickCity(page, 'Ramat Gan');
  release();
  await expect(result(page)).toBeVisible();
  await expect(field(page, 'City')).toContainText('Ramat Gan');
});

test('removing a detail from the text empties its field', async ({ page }) => {
  await english(page);
  await textBox(page).fill('4 rooms in Haifa');
  await expect(page.getByLabel('Rooms')).toHaveValue('4');
  await textBox(page).fill('a home in Haifa');
  await expect(page.getByLabel('Rooms')).toHaveValue('');
  await expect(field(page, 'City')).toContainText('Haifa');
});

test('neighborhood: no matches, clear, and reset on city change', async ({ page }) => {
  await english(page);
  await pickCity(page, 'Haifa');
  const neighborhood = field(page, 'Neighborhood');
  await neighborhood.fill('zzzz');
  await expect(page.getByText('No matches')).toBeVisible();
  await page.keyboard.press('Escape');

  await neighborhood.click();
  await page.getByRole('option').first().click();
  await expect(neighborhood).not.toHaveValue('');
  await page.getByRole('button', { name: 'Clear' }).click();
  await expect(neighborhood).toHaveValue('');

  await neighborhood.click();
  await page.getByRole('option').first().click();
  await pickCity(page, 'Ramat Gan');
  await expect(neighborhood).toHaveValue('');

  await pickCity(page, 'Unknown');
  await expect(neighborhood).toBeDisabled();
  await expect(field(page, 'District')).toBeDisabled();
});

test('map: hovering a city shows its price', async ({ page }) => {
  await english(page);
  await map(page).locator('path.leaflet-interactive').first().hover({ force: true });
  await expect(map(page).locator('.leaflet-tooltip')).toContainText(/Average|No data/);
});

test('map: clicking a neighborhood, and bare district ground, fills the form', async ({ page }) => {
  await english(page);
  await pickCity(page, 'Haifa');
  await expect(map(page).locator('.leaflet-tooltip', { hasText: /^Hadar$/ })).toBeVisible();
  // dispatchEvent: shapes overlap and may sit under a label or outside the small mobile viewport.
  await map(page).locator('.leaflet-overlay-pane path.leaflet-interactive').first().dispatchEvent('click');
  await expect(field(page, 'Neighborhood')).not.toHaveValue('');

  await map(page).locator('.leaflet-quarter-areas-pane path').first().dispatchEvent('click');
  await expect(field(page, 'District')).not.toContainText('Unknown');
});

test('About closes with its button and opens again', async ({ page }) => {
  await english(page);
  const about = page.getByRole('button', { name: 'About the data' });
  const dialog = page.getByRole('dialog');
  await about.click();
  await expect(dialog).toContainText('Sample rows');
  await dialog.getByRole('button', { name: 'Close' }).click();
  await expect(dialog).toBeHidden();
  await about.click();
  await expect(dialog).toBeVisible();
});

test('map code failing to load leaves the price check working', async ({ page }) => {
  await page.route(/MapView-.*\.js/, (r) => r.abort());
  await english(page);
  await expect(page.getByRole('alert')).toContainText("The map can't be shown");
  await checkText(page, '4 rooms in Haifa');
  await expect(verdict(page)).toBeVisible();
});

test('chart code failing to load keeps the rest of the answer', async ({ page }) => {
  await page.route(/TrendChart-.*\.js/, (r) => r.abort());
  await english(page);
  await checkText(page, '4 rooms in Haifa');
  await expect(verdict(page)).toBeVisible();
  await expect(result(page)).toContainText('Yearly change');
  await expect(result(page).locator('figure')).toHaveCount(0);
});

test('live parsing and city list failing still allow a text check', async ({ page }) => {
  await page.route(/\/api\/(meta|check\/parse)$/, (r) => r.fulfill({ body: '{}', status: 500 }));
  await english(page);
  await checkText(page, '4 rooms in Haifa');
  await expect(verdict(page)).toBeVisible();
});

test('a city picked before the map data arrives still moves the map', async ({ page }) => {
  const release = await hold(page, '**/api/areas');
  await english(page);
  await pickCity(page, 'Haifa');
  release();
  await expect(map(page).locator('.leaflet-tooltip', { hasText: /^Hadar$/ })).toBeVisible();
});

test('typing another city drops a neighborhood from the old one, even without the city list', async ({ page }) => {
  await page.route('**/api/meta', (route) => route.abort());
  const sent: { cityCode?: number; neighborhoodId?: number }[] = [];
  page.on('request', (r) => {
    if (r.url().endsWith('/api/check')) sent.push(r.postDataJSON().property ?? {});
  });
  await english(page);
  const shapes = map(page).locator('.leaflet-overlay-pane path.leaflet-interactive');
  await expect(shapes.first()).toBeVisible();
  const cities = await shapes.count();
  await shapes.first().click({ force: true });
  await expect.poll(() => shapes.count()).toBeGreaterThan(cities); // the city's neighborhoods are drawn
  await shapes.last().dispatchEvent('click');
  await check(page); // fields only: shows which city and neighborhood the map picked
  await expect(result(page)).toBeVisible();
  const picked = sent[0];
  expect(picked.neighborhoodId).toBeTruthy();

  const other = picked.cityCode === 4000 ? 'Tel Aviv' : 'Haifa';
  const parsed = page.waitForResponse('**/api/check/parse');
  await textBox(page).fill(`3 rooms in ${other}`);
  await parsed;
  await check(page);
  await expect.poll(() => sent.length).toBe(2);
  expect(sent[1].neighborhoodId).toBeUndefined();
});

test('reset empties the fields, the text and the answer', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'English' }).click();
  const box = page.getByLabel('Paste a listing or describe the home');
  const city = page.getByRole('combobox', { name: 'City' });
  const listing = '3 rooms in Ramat Gan, 75 sqm, asking 2.6M';
  await box.fill(listing);
  await page.getByRole('button', { exact: true, name: 'Check' }).click();
  await expect(page.getByTestId('result')).toBeVisible();
  await page.getByRole('button', { name: 'Reset' }).click();
  await expect(page.getByTestId('result')).toBeHidden();
  await expect(box).toHaveValue('');
  await expect(city).not.toContainText('Ramat Gan');
  await expect(page.getByRole('combobox', { name: 'District' })).toBeDisabled();
  await expect(page.getByLabel('Rooms')).toHaveValue('');
  await box.fill(listing); // the same text is read again after a reset
  await expect(page.getByLabel('Rooms')).toHaveValue('3');
});
