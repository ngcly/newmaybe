import { enabled } from './apps';
import { test, expect } from './test';

test('article navigation, theme persistence, real Pagefind search and mobile menu', async ({
  page,
}) => {
  test.skip(!enabled('main'));
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('http://127.0.0.1:4401/');
  await page.locator('#themeToggle').click();
  const theme = await page
    .locator('html')
    .evaluate((el) => (el.classList.contains('dark') ? 'dark' : 'light'));
  await page.locator('main a[href^="/writing/"]:not([href="/writing/"])').first().click();
  await expect(page).toHaveURL(/\/writing\/[^/]+\/?$/);
  await expect(page.locator('article').first()).toBeVisible();
  await page.reload();
  await expect(page.locator('html')).toHaveClass(new RegExp(`\\b${theme}\\b`));
  await page.locator('#search-nav-trigger').click();
  await page.locator('#search-input').fill('雨');
  await expect(page.locator('#search-results a[href*="/writing/"]').first()).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('#search-overlay')).toHaveAttribute('aria-hidden', 'true');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: '菜单', exact: true }).click();
  await expect(page.locator('#mobileMenu')).toHaveAttribute('aria-hidden', 'false');
  await page.keyboard.press('Escape');
  await expect(page.locator('#mobileMenu')).toHaveAttribute('aria-hidden', 'true');
  expect(errors).toEqual([]);
});

test('Studio accepts migrated content, exports PNG and formats text', async ({ page }) => {
  test.skip(!enabled('studio'));
  await page.goto('http://127.0.0.1:4404/?content=迁移后的卡片');
  await expect(page.getByRole('heading', { name: '念头/拾遗卡片生成器' })).toBeVisible();
  await expect(page.locator('textarea').first()).toHaveValue('迁移后的卡片');
  const downloadEvent = page.waitForEvent('download');
  await page.getByRole('button', { name: '导出卡片图片', exact: false }).click();
  const download = await downloadEvent;
  expect(download.suggestedFilename()).toBe('newmaybe-card-fragment-paper-2x.png');
  expect(await download.failure()).toBeNull();
  await page.getByRole('button', { name: '中英文混排优化' }).click();
  await page.locator('textarea:visible').first().fill('今天读Astro7,很好。');
  await page.getByRole('button', { name: '一键洗练排版' }).click();
  await expect(page.locator('textarea:visible').nth(1)).toHaveValue('今天读 Astro7，很好。');
});

test('Study preserves chapter completion on reload', async ({ page }) => {
  test.skip(!enabled('study'));
  await page.goto('http://127.0.0.1:4405/#/book/shenglvqimeng/read/0');
  await page.getByRole('button', { name: '标记已读', exact: true }).click();
  await page.reload();
  await expect(page.getByRole('button', { name: '已读', exact: true }).first()).toBeVisible();
  expect(
    await page.evaluate(() => JSON.parse(localStorage.getItem('linxia:read') || '{}')),
  ).toMatchObject({ shenglvqimeng: [0] });
});

test('Study mobile menu stays closed when navigating back', async ({ page }) => {
  test.skip(!enabled('study'));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('http://127.0.0.1:4405/');
  await page.getByRole('button', { name: '打开菜单', exact: true }).click();
  await page.getByRole('navigation').getByRole('link', { name: '书目', exact: true }).click();
  await expect(page).toHaveURL(/\/books$/);
  await expect(page.getByRole('button', { name: '打开菜单', exact: true })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('button', { name: '打开菜单', exact: true })).toBeVisible();
});

test('Lab experiments initialize and writing persists', async ({ page }) => {
  test.skip(!enabled('lab'));
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  for (const path of ['floating-verse', 'ink-flow', 'audio-zen']) {
    await page.goto(`http://127.0.0.1:4407/${path}/`);
    await expect(page.locator('canvas')).toBeVisible();
    await page.setViewportSize({ width: 1000, height: 700 });
    await page.mouse.move(400, 350);
    await page.mouse.click(400, 350);
  }
  await page.goto('http://127.0.0.1:4407/zen-writer/');
  await page.locator('#editor').fill('写下一段安静的文字');
  await expect(page.locator('#saveStatus')).toHaveText('已保存于本机');
  expect(await page.evaluate(() => localStorage.getItem('newmaybe_zen_draft'))).toBeNull();
  await page.reload();
  await expect(page.locator('#editor')).toHaveValue('写下一段安静的文字');
  expect(errors).toEqual([]);
});

for (const status of [200, 429, 503]) {
  test(`AI shows response or recoverable error (${status})`, async ({ page }) => {
    test.skip(!enabled('ai'));
    await page.route('**/all-content.json', (route) => route.fulfill({ json: [] }));
    await page.route('**/api/security', (route) => route.fulfill({ json: { required: false } }));
    await page.route('**/api/chat', (route) =>
      route.fulfill(
        status === 200
          ? {
              status,
              contentType: 'text/event-stream',
              body: 'data: {"response":"测试回答：慢慢阅读。"}\n\ndata: [DONE]\n\n',
            }
          : {
              status,
              json: {
                error: status === 429 ? '请求过多，请稍后重试。' : '服务暂不可用，请稍后重试。',
              },
            },
      ),
    );
    await page.goto('http://127.0.0.1:4403/');
    await page.getByRole('textbox', { name: '消息', exact: true }).fill('你好');
    await page.getByRole('button', { name: '发送', exact: true }).click();
    await expect(
      page
        .getByText(
          status === 200
            ? '测试回答：慢慢阅读。'
            : status === 429
              ? '请求过多，请稍后重试。'
              : '服务暂不可用，请稍后重试。',
          { exact: false },
        )
        .first(),
    ).toBeVisible();
    await expect(page.getByRole('button', { name: '发送', exact: true })).toBeEnabled();
  });
}

test('Lab sends a private draft to Graph by fragment and Graph asks before adding it', async ({
  page,
  context,
}) => {
  test.skip(!enabled('graph') || !enabled('lab'));
  await context.route('http://localhost:4322/**', (r) => r.fulfill({ body: 'Graph' }));
  await page.goto('http://127.0.0.1:4407/zen-writer/');
  const draft = '草稿里的雨声 + & #\n下一行。';
  await page.locator('#editor').fill(draft);
  await page.keyboard.press('Tab');
  await page.mouse.move(50, 50);
  await page.locator('#take').click();
  await page.locator('#sendToGraphBtn').click();
  await expect(page.locator('#passage')).toHaveValue(draft);
  const popup = page.waitForEvent('popup');
  await page.locator('#send').click();
  const graph = await popup;
  const link = new URL(graph.url());
  expect(link.origin).toBe('http://localhost:4322');
  expect(link.search).toBe('');
  expect(new URLSearchParams(link.hash.slice(1)).get('draft')).toBe(draft);
  await graph.goto('http://127.0.0.1:4402/' + link.hash);
  await expect(graph.locator('#draft-text')).toHaveValue(draft);
  await expect(graph).toHaveURL('http://127.0.0.1:4402/');
  await graph.locator('#accept').click();
  await expect(graph.locator('#sandbox-pick')).toHaveText(draft);
  await graph.locator('#btn-trail').click();
  await expect(graph.locator('#reader')).not.toContainText(draft);
  await graph.close();
});

test('Graph loads content and opens Studio cards with a quoted source', async ({
  page,
  context,
}) => {
  test.skip(!enabled('graph'));
  await context.route('https://studio.newmaybe.com/**', (route) =>
    route.fulfill({ body: 'Studio' }),
  );
  await page.goto('http://127.0.0.1:4402/?focus=fragments/240601-rain');
  await expect(page.locator('#graph circle').first()).toBeVisible();
  await expect(page.locator('#read-title')).toHaveText('窗外的雨');
  await page.locator('#more').click();
  await page.locator('#btn-send-to-card').click();
  await expect(page.locator('#draft-text')).toHaveValue(/一张还没写字的白纸。/);
  const popupEvent = page.waitForEvent('popup');
  await page.locator('#accept').click();
  const popup = await popupEvent;
  const link = new URL(popup.url());
  expect(link.origin).toBe('https://studio.newmaybe.com');
  expect(link.search).toBe('?tab=card');
  const value = new URLSearchParams(link.hash.slice(1)).get('draft');
  const citation = JSON.parse(new URLSearchParams(link.hash.slice(1)).get('citation')!);
  expect(citation).toMatchObject({
    version: 1,
    title: '窗外的雨',
    author: 'newmaybe',
    source: '《窗外的雨》',
    date: '2026-06-01',
    url: 'https://newmaybe.com/fragments/#240601-rain',
  });
  expect(value).toContain('\n\n');
  expect(value).toContain('窗外的雨把城市');
  if (enabled('studio')) {
    await popup.goto('http://127.0.0.1:4404/' + link.search + link.hash);
    await expect(popup.locator('#card-exc-content')).toHaveValue(value!);
    await expect(popup.locator('#card-exc-author')).toHaveValue(citation.author);
    await expect(popup.locator('#card-exc-source')).toHaveValue(citation.source);
    await expect(popup.getByRole('link', { name: '读原文 ↗' })).toHaveAttribute(
      'href',
      citation.url,
    );
    await expect(popup).toHaveURL('http://127.0.0.1:4404/');
  }
  await popup.close();
});

test('Main → Graph → Studio keeps the second work and credits it separately', async ({
  page,
  context,
}, info) => {
  test.skip(!enabled('main') || !enabled('graph') || !enabled('studio'));
  await context.route('https://studio.newmaybe.com/**', (r) => r.fulfill({ body: 'Studio' }));
  await page.route('https://club.newmaybe.com/**', (r) => r.abort());
  await page.goto('http://127.0.0.1:4401/writing/rainy_alley_remembered/');
  const href = new URL((await page.locator('main .graph-link').getAttribute('href'))!);
  expect(href.origin).toBe('https://graph.newmaybe.com');
  expect(href.searchParams.get('focus')).toBe('posts/rainy_alley_remembered');
  await page.goto('http://127.0.0.1:4402/' + href.search);
  await expect(page.locator('#read-title')).toHaveText('记忆里的雨巷');
  await page
    .locator('#connections-list')
    .getByRole('button', { name: '细雨润芳尘', exact: true })
    .click();
  await expect(page.locator('#read-title')).toHaveText('细雨润芳尘');
  const original = await page.locator('#passage').innerText();
  await page.locator('#more').click();
  await page.locator('#btn-send-to-studio').click();
  await expect(page.locator('#citation')).toContainText('兰陵笑笑生 《金瓶梅》');
  const popup = page.waitForEvent('popup');
  await page.locator('#accept').click();
  const studio = await popup;
  const url = new URL(studio.url());
  expect(url.search).toBe('?tab=poster');
  await studio.goto('http://127.0.0.1:4404/' + url.search + url.hash);
  await expect(studio.locator('#poster-title')).toHaveValue('细雨润芳尘');
  await expect(studio.locator('#poster-quote')).toHaveValue(original);
  await expect(studio.locator('#poster-stamp')).toHaveValue('兰陵笑笑生');
  await expect(studio.locator('#poster-subtitle')).toHaveValue('兰陵笑笑生 《金瓶梅》');
  await expect(studio.locator('a[href*="/excerpts/#250701-rain"]')).toBeVisible();
  await expect(studio).toHaveURL('http://127.0.0.1:4404/');
  await studio.screenshot({ path: info.outputPath('studio-source.png') });
  await studio.close();
});

test('Graph shows a public featured issue only when the current source matches', async ({
  page,
}) => {
  test.skip(!enabled('graph'));
  const root = 'http://127.0.0.1:4402/?focus=posts/rainy_alley_remembered';
  await page.route('https://club.newmaybe.com/api/reading', (r) =>
    r.fulfill({
      headers: { 'Access-Control-Allow-Origin': '*' },
      json: {
        issues: [
          { slug: '../private', sourcePost: 'other', title: '无关' },
          { slug: 'rain', sourcePost: 'rainy_alley_remembered', title: '雨巷' },
        ],
      },
    }),
  );
  await page.goto(root);
  await expect(page.locator('#related-sites a')).toHaveAttribute(
    'href',
    'https://club.newmaybe.com/featured/rain',
  );
  await page.route('https://club.newmaybe.com/api/reading', (r) => r.abort());
  await page.reload();
  await expect(page.locator('#read-title')).toHaveText('记忆里的雨巷');
  await expect(page.locator('#related-sites a')).toHaveCount(0);
  await page.locator('#compare').click();
  await expect(page.locator('#parallel')).toBeVisible();
});

test('Graph validates the exact public Study chapter and gracefully handles changed text', async ({
  page,
  request,
}) => {
  test.skip(!enabled('study') || !enabled('graph'));
  const link = 'http://127.0.0.1:4402/?focus=excerpts/250701-rain';
  const headers = { 'Access-Control-Allow-Origin': '*' };
  await page.route('https://study.newmaybe.com/**', async (r) => {
    const local = await request.get('http://127.0.0.1:4405' + new URL(r.request().url()).pathname);
    await r.fulfill({ headers, json: await local.json() });
  });
  await page.goto(link);
  await expect(page.locator('#related-sites a')).toHaveAttribute(
    'href',
    'https://study.newmaybe.com/book/jinpingmei/read/64',
  );
  await page.route('**/texts/jinpingmei/64.json', (r) =>
    r.fulfill({ headers, json: { title: '另一回', paras: [] } }),
  );
  const done = page.waitForResponse('**/texts/jinpingmei/64.json');
  await page.reload();
  await done;
  await expect(page.locator('#related-sites a')).toHaveCount(0);
  await expect(page.locator('#passage')).toContainText('细雨润芳尘');
});
