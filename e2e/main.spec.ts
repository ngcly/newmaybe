import { expect, test, type Route } from './test';
import { enabled } from './apps';

test('Main clearing a search invalidates pending results', async ({ page }) => {
  test.skip(!enabled('main'));
  await page.goto('http://127.0.0.1:4401/');
  await page.locator('#search-nav-trigger').click();
  await page.locator('#search-input').fill('雨');
  await expect(page.locator('.search-result-item').first()).toBeVisible();
  await page.locator('#search-input').evaluate((input) => {
    const element = input as HTMLInputElement;
    element.value = '清明';
    element.dispatchEvent(new Event('input'));
    element.value = '';
    element.dispatchEvent(new Event('input'));
  });
  await page.waitForTimeout(500);
  await expect(page.locator('#search-input')).toHaveValue('');
  await expect(page.locator('.search-result-item')).toHaveCount(0);
});

test('Main ignores an older Pagefind response after the new query completes', async ({ page }) => {
  test.skip(!enabled('main'));
  let held: Route | undefined;
  await page.route('**/pagefind/pagefind.js', (route) =>
    route.fulfill({
      contentType: 'text/javascript',
      body: `export async function init() {}
      export async function search(query) {
        const title = await (await fetch('/__test-search?q=' + encodeURIComponent(query))).text();
        return { results: [{ data: async () => ({ url: '/writing/test/', meta: { title }, excerpt: title }) }] };
      }`,
    }),
  );
  await page.route('**/__test-search?*', (route) => {
    if (new URL(route.request().url()).searchParams.get('q') === '旧查询') {
      held = route;
      return;
    }
    return route.fulfill({ body: '新结果' });
  });
  await page.goto('http://127.0.0.1:4401/');
  await page.locator('#search-nav-trigger').click();
  await page.locator('#search-input').fill('旧查询');
  await expect.poll(() => Boolean(held)).toBe(true);
  await page.locator('#search-input').fill('新查询');
  await expect(page.locator('.search-result-item')).toContainText('新结果');
  await held!.fulfill({ body: '旧结果' });
  await page.waitForTimeout(300);
  await expect(page.locator('.search-result-item')).toContainText('新结果');
  await expect(page.locator('#search-results')).not.toContainText('旧结果');
});
