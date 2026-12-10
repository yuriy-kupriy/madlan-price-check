import { expect, type Page, test } from '@playwright/test';

const html = (page: Page) => page.locator('html');

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    if (!sessionStorage.getItem('e2e')) {
      localStorage.clear();
      sessionStorage.setItem('e2e', '1');
    }
  });
});

test('opens in Hebrew, right-to-left', async ({ page }) => {
  await page.goto('/');
  await expect(html(page)).toHaveAttribute('dir', 'rtl');
  await expect(html(page)).toHaveAttribute('lang', 'he');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('בדיקת מחיר דירה');
});

test('switches to English and back; the choice survives a reload', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'English' }).click();
  await expect(html(page)).toHaveAttribute('dir', 'ltr');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Home price check');
  await page.reload();
  await expect(html(page)).toHaveAttribute('lang', 'en');
  await page.getByRole('button', { name: 'עברית' }).click();
  await expect(html(page)).toHaveAttribute('dir', 'rtl');
});

test('free text in Hebrew → verdict, range and explanation; the form shows what was understood', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('הדביקו מודעה או תארו את הדירה').fill('דירת 4 חדרים בפלורנטין, תל אביב, 4.4 מיליון');
  await page.getByRole('button', { name: 'בדיקה' }).click();
  const result = page.getByTestId('result');
  await expect(result.getByRole('heading', { level: 2 })).toBeVisible();
  await expect(result.locator('blockquote')).not.toBeEmpty();
  await expect(page.getByRole('combobox', { name: 'עיר' })).toContainText('תל אביב');
  await expect(page.getByLabel('חדרים')).toHaveValue('4');
});

test('structured form: pick city, filter districts, enter rooms and price', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'English' }).click();
  await page.getByRole('combobox', { name: 'City' }).click();
  await page.getByRole('option', { name: 'Haifa' }).click();
  const district = page.getByRole('combobox', { name: 'Neighborhood' });
  await expect(district).toBeEnabled();
  await district.click();
  const first = (await page.getByRole('option').first().innerText()).trim();
  await district.fill(first.slice(0, 3)); // typing filters the list
  await expect(page.getByRole('option', { name: first })).toBeVisible();
  await page.getByRole('option', { name: first }).click();
  await expect(district).toHaveValue(first);
  await page.getByLabel('Rooms').fill('4');
  await page.getByLabel('Asking price (₪)').fill('2500000');
  await page.getByRole('button', { exact: true, name: 'Check' }).click();
  const result = page.getByTestId('result');
  await expect(result.getByRole('heading', { level: 2 })).toHaveText(/range/);
  await expect(result).toContainText('From the form');
});

test('picking a district narrows the neighborhood list', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'English' }).click();
  await page.getByRole('combobox', { name: 'City' }).click();
  await page.getByRole('option', { name: 'Haifa' }).click();
  const neighborhood = page.getByRole('combobox', { name: 'Neighborhood' });
  await neighborhood.click();
  const all = await page.getByRole('option').count();
  await page.keyboard.press('Escape');
  await page.getByRole('combobox', { name: 'District' }).click();
  await page.getByRole('option', { exact: true, name: 'Hadar' }).click();
  await neighborhood.click();
  await expect.poll(() => page.getByRole('option').count()).toBeLessThan(all);
});

test('text fills the fields while typing, and the fields write text', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'English' }).click();
  const box = page.getByLabel('Paste a listing or describe the home');
  await page.getByRole('combobox', { name: 'City' }).click();
  await page.getByRole('option', { name: 'Haifa' }).click();
  await page.getByLabel('Rooms').fill('4');
  await expect(box).toHaveValue('4 rooms, Haifa');
  await box.fill('3 rooms in Ramat Gan, 75 sqm, asking 2.6M');
  await expect(page.getByRole('combobox', { name: 'City' })).toContainText('Ramat Gan');
  await expect(page.getByLabel('Rooms')).toHaveValue('3');
  await page.getByLabel('Rooms').fill('5'); // a manual change rewrites the text from the fields
  await expect(box).toHaveValue('5 rooms, Ramat Gan, 75 sqm, asking 2,600,000 ₪');
});

test('district: form and map follow each other', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'English' }).click();
  await page.getByRole('combobox', { name: 'City' }).click();
  await page.getByRole('option', { name: 'Haifa' }).click();
  const label = (name: string) =>
    page.getByTestId('map').locator('.leaflet-tooltip', { hasText: new RegExp(`^${name}$`) });
  await expect(label('Hadar')).toBeVisible(); // picking the city alone already moves the map
  const district = page.getByRole('combobox', { name: 'District' });
  await district.click();
  await page.getByRole('option', { exact: true, name: 'Hadar' }).click();
  await expect(label('Hadar')).toBeVisible(); // the map moved in far enough to draw districts
  await label('Carmel Center').dispatchEvent('click');
  await expect(district).toContainText('Carmel Center');
});

test('a neighborhood picked in the form is highlighted on the map', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'English' }).click();
  await page.getByRole('combobox', { name: 'City' }).click();
  await page.getByRole('option', { name: 'Haifa' }).click();
  await page.getByRole('combobox', { name: 'Neighborhood' }).click();
  await page.getByRole('option').first().click();
  const highlighted = page.getByTestId('map').locator('path.leaflet-interactive[stroke="#db2777"]');
  await expect(highlighted).toHaveCount(1);
  await page.reload(); // typed text selects too, and the map must zoom in enough to show it
  await page.getByLabel('Paste a listing or describe the home').fill('4 rooms in Florentin');
  await expect(highlighted).toHaveCount(1);
});

test('about dialog shows data quality and closes with Escape', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'על הנתונים' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('table')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
});

test('map draws areas and a legend; clicking a city prefills the form', async ({ page }) => {
  await page.goto('/');
  const map = page.getByTestId('map');
  await expect(map.locator('path.leaflet-interactive').first()).toBeVisible();
  await expect(map).toContainText('מחיר ממוצע');
  await map.locator('path.leaflet-interactive').first().click({ force: true });
  await expect(page.getByRole('combobox', { name: 'עיר' })).not.toContainText('לא ידוע');
});

test('a map point with no center still draws; the map does not crash', async ({ page }) => {
  const point = {
    geometry: { coordinates: [34.8, 32.07], type: 'Point' },
    properties: {
      baseline: 2000000,
      cityCode: 1,
      id: 1,
      nameEn: 'Tel Aviv',
      nameHe: 'תל אביב',
      quarters: 4,
      sampleCount: 5,
      type: 'locality',
      yearChangePct: 1,
    },
    type: 'Feature',
  };
  await page.route('**/api/areas', (r) =>
    r.fulfill({
      body: JSON.stringify({ features: [point], type: 'FeatureCollection' }),
      contentType: 'application/json',
    }),
  );
  await page.goto('/');
  await expect(page.getByTestId('map').locator('path.leaflet-interactive').first()).toBeVisible();
  await expect(page.getByTestId('map').getByRole('alert')).toHaveCount(0);
});

test('API failure on check shows an error, not a spinner', async ({ page }) => {
  await page.route('**/api/check', (r) => r.fulfill({ body: '{}', status: 500 }));
  await page.goto('/');
  await page.getByLabel('הדביקו מודעה או תארו את הדירה').fill('4 חדרים בחיפה');
  await page.getByRole('button', { name: 'בדיקה' }).click();
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(page.getByRole('button', { name: 'בדיקה' })).toBeEnabled();
});

test('map data failure does not break the price check', async ({ page }) => {
  await page.route('**/api/areas', (r) => r.fulfill({ body: '{}', status: 500 }));
  await page.goto('/');
  await expect(page.getByTestId('map').getByRole('alert')).toBeVisible();
  await page.getByLabel('הדביקו מודעה או תארו את הדירה').fill('4 חדרים בחיפה 2.5 מיליון');
  await page.getByRole('button', { name: 'בדיקה' }).click();
  await expect(page.getByTestId('result')).toBeVisible();
});

test('Check without a location says what is missing, until the form changes', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'English' }).click();
  await page.getByLabel('Rooms').fill('4');
  await page.getByRole('button', { exact: true, name: 'Check' }).click();
  const message = page.getByText('Add a location');
  await expect(message).toBeVisible();
  await page.getByRole('combobox', { name: 'City' }).click();
  await page.getByRole('option', { name: 'Haifa' }).click();
  await expect(message).toBeHidden();
});

test('a failed About download shows a message and keeps the page', async ({ page }) => {
  await page.route(/AboutDialog-.*\.js/, (r) => r.abort());
  await page.goto('/');
  await page.getByRole('button', { name: 'על הנתונים' }).click();
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(page.getByRole('button', { name: 'בדיקה' })).toBeVisible();
});
