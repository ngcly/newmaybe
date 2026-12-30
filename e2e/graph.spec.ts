import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from './test';
import { enabled } from './apps';

const graph = {
  trails: [],
  relations: [],
  nodes: [
    {
      id: 'notes/a',
      title: '旧标题',
      group: 'notes',
      url: 'https://newmaybe.com/old',
      preview: '昨天',
      date: '2026-01-01',
      kind: '笔记',
      tags: [],
    },
    {
      id: 'posts/b',
      title: '另一个节点',
      group: 'posts',
      url: 'https://newmaybe.com/writing/b/',
      preview: '今天',
      date: '2026-01-02',
      kind: '诗歌',
      tags: [],
    },
  ],
  links: [],
};

async function openGraph(page: Page) {
  await page.route('**/graph-data.json', (route) => route.fulfill({ json: graph }));
  await page.goto('http://127.0.0.1:4402/?view=map');
  await expect(page.locator('#graph circle')).toHaveCount(2);
}

test('Graph controls collapse to expose the canvas on mobile', async ({ page }, testInfo) => {
  test.skip(!enabled('graph'));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('http://127.0.0.1:4402/?view=map');
  await page.getByRole('button', { name: '收起面板' }).click();
  await expect(page.locator('#graph-controls')).toBeHidden();
  await expect(page.getByRole('button', { name: '展开面板' })).toHaveAttribute(
    'aria-expanded',
    'false',
  );
  await page.screenshot({ path: testInfo.outputPath('graph-mobile-collapsed.png') });
  await page.getByRole('button', { name: '展开面板' }).click();
  await expect(page.locator('#graph-controls')).toBeVisible();
});

test('Graph keeps imported sandbox nodes and edges across view switches', async ({ page }) => {
  test.skip(!enabled('graph'));
  await page.route('**/graph-data.json', (route) =>
    route.fulfill({
      json: {
        nodes: [{ ...graph.nodes[0], title: '花园节点' }],
        trails: [],
        relations: [],
        links: [],
      },
    }),
  );
  page.on('dialog', (dialog) => dialog.accept());
  await page.goto('http://127.0.0.1:4402/?view=map');
  await expect(page.locator('#graph circle')).toHaveCount(1);
  await page.locator('#btn-mode-sandbox').click();
  await page.locator('#import-json-file').setInputFiles({
    name: 'sandbox.json',
    mimeType: 'application/json',
    buffer: Buffer.from(
      JSON.stringify({
        nodes: [
          { id: 'notes/a', title: '我的节点', group: 'notes' },
          { id: 'posts/b', title: '另一个节点', group: 'posts' },
        ],
        links: [{ source: 'notes/a', target: 'posts/b' }],
      }),
    ),
  });
  await expect(page.locator('#graph .link')).toHaveCount(1);
  await page.locator('#btn-mode-view').click();
  await expect(page.locator('#graph circle')).toHaveCount(1);
  await page.locator('#btn-mode-sandbox').click();
  await expect(page.locator('#graph circle')).toHaveCount(2);
  await expect(page.locator('#graph .link')).toHaveCount(1);
  await expect(page.locator('#graph text').first()).toHaveText('我的节点');
});

test('Graph export keeps the displayed viewport', async ({ page }) => {
  test.skip(!enabled('graph'));
  await openGraph(page);
  await page.locator('#graph-theme-toggle').click();
  await page.locator('#graph circle').first().press('Enter');
  const color = await page
    .locator('#graph .active-selected circle')
    .evaluate((el) => getComputedStyle(el).stroke);
  const bounds = await page.locator('#graph').boundingBox();
  const downloaded = page.waitForEvent('download');
  await page.locator('#btn-download-svg').click();
  const download = await downloaded;
  const source = await readFile((await download.path())!, 'utf8');
  expect(source).toContain(`viewBox="0 0 ${bounds!.width} ${bounds!.height}"`);
  expect(source).toContain(`stroke="${color}"`);
  expect(source).not.toContain('edge-target');
});

test('Graph import updates existing node content and link data', async ({ page, context }) => {
  test.skip(!enabled('graph'));
  await openGraph(page);
  page.on('dialog', (dialog) => dialog.accept());
  await page.locator('#btn-mode-sandbox').click();
  await page.locator('#import-json-file').setInputFiles({
    name: 'graph.json',
    mimeType: 'application/json',
    buffer: Buffer.from(
      JSON.stringify({
        ...graph,
        nodes: [
          { ...graph.nodes[0], title: '新标题', group: 'posts', url: 'https://newmaybe.com/new' },
          graph.nodes[1],
        ],
      }),
    ),
  });
  await expect(page.locator('#graph text').first()).toHaveText('新标题');
  await expect(page.locator('#graph circle').first()).toHaveAttribute('aria-label', /新标题/);
  await context.route('https://newmaybe.com/new', (route) =>
    route.fulfill({ body: 'Imported node target' }),
  );
  const popup = page.waitForEvent('popup');
  await page.locator('#graph circle').first().dispatchEvent('dblclick');
  const opened = await popup;
  expect(opened.url()).toContain('/new');
  await opened.close();
});

test('Graph deleting a selected endpoint cannot create a dangling link', async ({ page }) => {
  test.skip(!enabled('graph'));
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('dialog', (dialog) => dialog.accept());
  await openGraph(page);
  await page.locator('#btn-mode-sandbox').click();
  await page.locator('#graph circle').first().dispatchEvent('click');
  await page.locator('#btn-set-source').click();
  await page.locator('#btn-delete-selected').click();
  await page.locator('#graph circle').first().dispatchEvent('click');
  await page.locator('#btn-set-target').click();
  await page.locator('#btn-create-link').click();
  await expect(page.locator('#link-source-label')).toHaveText('起点: 未选择');
  await expect(page.locator('#graph .link')).toHaveCount(0);
  expect(errors).toEqual([]);
});

const base = 'http://127.0.0.1:4402/';
test.describe('Graph reading', () => {
  test.skip(!enabled('graph'));
  test('exports all template directions and keeps private edits out of public navigation', async ({
    page,
  }) => {
    const data = await (await page.request.get(base + 'graph-data.json')).json();
    await page.goto(base + '?add_node=do-not-import#draft=discard-me');
    await expect(page.locator('#draft-text')).toHaveValue('discard-me');
    await page.locator('#cancel').click();
    await expect(page).toHaveURL(base);
    await page.locator('#btn-mode-sandbox').click();
    await expect(page.locator('#graph circle')).toHaveCount(data.nodes.length);
    const draft = '私人摘记一行\n换行 & # +';
    await page.locator('#node-title-input').fill(draft);
    await page.locator('#btn-add-node').click();
    const transfer = page.waitForEvent('download');
    await page.locator('#btn-export-json').click();
    const exported = JSON.parse(await readFile((await (await transfer).path())!, 'utf8'));
    expect(exported.links).toEqual(data.links);
    expect(exported.nodes).toHaveLength(data.nodes.length + 1);
    expect(exported.nodes.at(-1).title).toBe(draft);
    expect(Object.keys(exported.nodes[0]).sort()).toEqual(['group', 'id', 'title', 'url']);
    await page.locator('#btn-trail').click();
    await expect(page.locator('#read-meta')).toContainText('04 / 05');
    expect(await page.evaluate(() => JSON.stringify(history.state))).not.toContain('私人摘记');
    await page.locator('#open-search').click();
    await page.locator('#graph-search').fill('私人摘记');
    await expect(page.locator('#search-results button')).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(page.locator('#open-search')).toBeFocused();
  });
  test('reads all published routes, compares sources and returns from a fork', async ({
    page,
  }, info) => {
    await page.goto(base);
    await expect(page.locator('#read-meta')).toContainText('04 / 05');
    await expect(page.locator('#passage')).toContainText('没写字的白纸');
    await page.screenshot({ path: info.outputPath('walk.png'), fullPage: true });
    await page.locator('#compare').click();
    await expect(page.locator('#parallel')).toContainText('墨痕淡，纸泛黄');
    await page.keyboard.press('Escape');
    await expect(page.locator('#compare')).toBeFocused();
    await page.locator('#prev').click();
    await expect(page.locator('#compare')).toContainText('窗外的雨');
    await expect(page.locator('#original')).toHaveAttribute(
      'href',
      /writing\/rainy_alley_remembered\/$/,
    );
    await page.getByRole('button', { name: '岔路 · 细雨润芳尘', exact: true }).click();
    await expect(page.locator('#read-date')).toContainText('兰陵笑笑生 · 《金瓶梅》');
    await page.reload();
    await expect(page.locator('#read-meta')).toContainText('岔路');
    await page.locator('#prev').click();
    await expect(page.locator('#read-title')).toHaveText('记忆里的雨巷');
    await page.goBack();
    await expect(page.locator('#read-title')).toHaveText('细雨润芳尘');
    await page.locator('#next').click();
    await expect(page.locator('#read-title')).toHaveText('窗外的雨');
    await page.locator('#next').click();
    await expect(page.locator('#ending')).toContainText('风却不是你');
    await page
      .locator('#ending')
      .getByText(/两年的念/)
      .click();
    await expect(page.locator('#read-title')).toHaveText('两年的念');
    await page.locator('#return-trail').click();
    await expect(page.locator('#read-title')).toHaveText('那年，那人，那条路');
    for (const [name, count] of [
      ['一场雨，十五年', 5],
      ['离开校园以后', 4],
      ['深夜独白', 5],
    ] as const) {
      await page.getByRole('button', { name, exact: true }).click();
      const stations = page.locator('#stations button');
      await expect(stations).toHaveCount(count + 1);
      for (const pin of await stations.all()) {
        await pin.press('Enter');
        await expect(page.locator('#read-title')).toHaveText(
          await pin.locator('.caption').innerText(),
        );
        await expect(pin).toHaveAttribute('aria-current', 'step');
        await expect(page.locator('#passage')).not.toBeEmpty();
        await expect(page.locator('#guide')).not.toBeEmpty();
      }
    }
  });
  test('searches original text and sources, distinguishes unlinked excerpts and keeps the catalog usable', async ({
    page,
  }, info) => {
    await page.goto(base);
    await page.locator('#open-search').click();
    const query = page.locator('#graph-search');
    await query.fill('不存在的关键字');
    await expect(page.locator('#search-summary')).toContainText('没有匹配');
    await query.fill('金瓶梅');
    const results = page.locator('#search-results button');
    expect(
      new Set(await results.locator('span:first-child').allTextContents()).size,
    ).toBeGreaterThan(1);
    await expect(results.first()).toContainText('出处');
    await query.fill('镜湖水');
    await query.press('Enter');
    await expect(page.locator('#read-date')).toContainText('贺知章');
    await expect(page.locator('#comment')).toContainText('物是人非');
    await expect(page.locator('#connections')).toContainText('同日收录');
    await expect(page.locator('#connections')).toContainText('坐时衣带');
    expect(page.url()).not.toContain(encodeURIComponent('镜湖水'));
    await page.locator('#btn-catalog').click();
    const data = await (await page.request.get(base + 'graph-data.json')).json();
    await expect(page.locator('#catalog-list button')).toHaveCount(data.nodes.length);
    await page.locator('#filter-scope').selectOption('single');
    await page.locator('#filter-kind').selectOption('拾遗');
    await page.locator('#filter-year').selectOption('2025');
    await expect(page.locator('#catalog-list')).toContainText('惟有门前镜湖水');
    await page.screenshot({ path: info.outputPath('directory.png'), fullPage: true });
    await page.locator('#filters-clear').click();
    await page.locator('#filter-scope').selectOption('double');
    await expect(page.locator('#catalog-list')).toContainText('慢阅读');
    await page.locator('#filter-year').selectOption('2011');
    await expect(page.locator('#catalog-count')).toContainText('没有符合');
  });
  test('deduplicates public edges, supports keyboard focus, resize and image download', async ({
    page,
  }, info) => {
    await page.goto(base + '?view=map');
    const data = await (await page.request.get(base + 'graph-data.json')).json();
    const pairs = new Set(
      data.links.map((l: { source: string; target: string }) =>
        [l.source, l.target].sort().join('/'),
      ),
    );
    await expect(page.locator('#graph .link')).toHaveCount(pairs.size);
    await page.screenshot({ path: info.outputPath('network.png'), fullPage: true });
    await page.locator('#graph .link').first().dispatchEvent('click');
    await expect(page.locator('#parallel')).toBeVisible();
    await page.keyboard.press('Escape');
    const first = page.locator('#graph circle').first();
    await first.press('Enter');
    await expect(page.locator('#graph .active-selected')).toHaveCount(1);
    await first.press('ArrowRight');
    await expect(page.locator('#graph .active-selected circle')).toBeFocused();
    await page.setViewportSize({ width: 768, height: 900 });
    const graph = page.locator('#graph');
    await expect
      .poll(async () =>
        graph.evaluate((s) => {
          const f = s.querySelector('.active-selected circle')!.getBoundingClientRect();
          const b = s.getBoundingClientRect();
          return Math.abs(f.x + f.width / 2 - b.x - b.width / 2);
        }),
      )
      .toBeLessThan(2);
    const file = page.waitForEvent('download');
    await page.locator('#btn-download-png').click();
    const bytes = await readFile((await (await file).path())!);
    expect(bytes.toString('ascii', 1, 4)).toBe('PNG');
    const rect = await graph.boundingBox();
    expect(Math.abs(bytes.readUInt32BE(16) - rect!.width * 2)).toBeLessThanOrEqual(2);
  });
  test('preserves a private draft through a failed load, retry and mode switches', async ({
    page,
  }) => {
    const body = '第一段私人文字。\n第二段继续。';
    await page.route('**/graph-data.json', (r) => r.fulfill({ status: 503, body: 'unavailable' }), {
      times: 1,
    });
    await page.goto(base + '?focus=posts/qingming_rain#draft=' + encodeURIComponent(body));
    await expect(page.locator('#handoff')).toBeVisible();
    expect(page.url()).not.toContain('#');
    await page.locator('#accept').click();
    await expect(page.locator('#sandbox-pick')).toHaveText(body);
    await expect(page.locator('#error')).toBeVisible();
    await page.locator('#retry').click();
    await expect(page.locator('#btn-mode-view')).toBeEnabled();
    await page.locator('#btn-mode-view').click();
    await expect(page.locator('#read-title')).toHaveText('清明雨');
    await expect(page.locator('#graph')).not.toContainText('私人文字');
    await page.locator('#btn-mode-sandbox').click();
    await expect(page.locator('#sandbox-pick')).toHaveText(body);
    await page.locator('#sandbox-actions').getByText('问园丁').click();
    await expect(page.locator('#draft-text')).toHaveValue(body);
    await page.locator('#cancel').click();
    await page.locator('#import-json-file').setInputFiles({
      name: 'invalid.json',
      mimeType: 'application/json',
      buffer: Buffer.from('invalid'),
    });
    await expect(page.locator('#notice')).toContainText('导入失败');
    await expect(page.locator('#sandbox-pick')).toHaveText(body);
  });
  test('provides a readable fallback and handles unavailable focus links', async ({ page }) => {
    await page.route('**/graph-data.json', (r) => r.fulfill({ json: {} }), { times: 1 });
    await page.goto(base + '?focus=missing');
    await expect(page.locator('#error')).toBeVisible();
    await expect(page.locator('#fallback')).toContainText('一场雨，十五年');
    await page.locator('#empty-sandbox').click();
    await expect(page.locator('#sandbox-controls')).toBeVisible();
    await page.locator('#empty-sandbox').click();
    await expect(page.locator('#fallback')).toBeVisible();
    await page.locator('#retry').click();
    await expect(page.locator('#catalog')).toBeVisible();
    await expect(page.locator('#notice')).toContainText('位置暂不可用');
  });
  test('fits phones and tablets, including the station list and return controls', async ({
    page,
  }, info) => {
    await page.goto(base);
    await expect(page.locator('#walk')).toBeVisible();
    for (const width of [320, 390, 768, 1280]) {
      await page.setViewportSize({ width, height: 844 });
      await expect
        .poll(async () => page.evaluate(() => document.documentElement.scrollWidth))
        .toBe(width);
      await page.screenshot({ path: info.outputPath('walk-' + width + '.png'), fullPage: true });
      const overflow = await page.locator('#walk-map').evaluate((el) => {
        const box = el.getBoundingClientRect();
        return Array.from(el.querySelectorAll('.caption'))
          .filter((c) => {
            const r = c.getBoundingClientRect();
            return r.x < box.x || r.right > box.right || r.y < box.y || r.bottom > box.bottom;
          })
          .map((n) => n.textContent);
      });
      expect(overflow).toEqual([]);
    }
    await page.locator('#walk-list').click();
    await page.locator('#first').click();
    await expect(page.locator('#read-title')).toHaveText('清明雨悼');
  });

  test('keeps all three maps stable and legible at phone width', async ({ page }, info) => {
    await page.setViewportSize({ width: 320, height: 740 });
    await page.goto(base);
    for (const slug of ['rain', 'leaving', 'night']) {
      const i = ['rain', 'leaving', 'night'].indexOf(slug);
      await page.locator('#trails button').nth(i).click();
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.screenshot({ path: info.outputPath(slug + '-mobile.png'), fullPage: true });
      const map = page.locator('#walk-map');
      const coords = () =>
        map.evaluate((el) => {
          const bounds = el.getBoundingClientRect();
          return Array.from(el.querySelectorAll('.caption')).map((span) => {
            const r = span.getBoundingClientRect();
            return [
              r.x - bounds.x,
              r.y - bounds.y,
              bounds.right - r.right,
              bounds.bottom - r.bottom,
            ];
          });
        });
      const initial = await coords();
      expect(Math.min(...initial.flat())).toBeGreaterThanOrEqual(0);
      await page.locator('#stations button').last().click();
      expect(await coords()).toEqual(initial);
    }
  });

  test('retains the public camera, selection and search after exploring the sandbox', async ({
    page,
  }) => {
    await page.goto(base + '?focus=posts/qingming_rain');
    const stage = page.locator('#graph > g');
    await expect(page.locator('#graph .active-selected')).toHaveCount(1);
    await page.locator('#raise').click();
    const before = await stage.getAttribute('transform');
    await page.locator('#btn-mode-sandbox').click();
    await page.locator('.sb-list summary').click();
    await page.locator('#sandbox-search').fill('白纸没有命中');
    await expect(page.locator('#sandbox-nodes')).toContainText('没有匹配');
    await page.locator('#sandbox-search').fill('窗外');
    await page.locator('#graph .node').first().dispatchEvent('mouseenter');
    await page.locator('#graph .node').first().dispatchEvent('mouseleave');
    await expect(page.locator('#graph .node:not(.dimmed)')).toHaveCount(1);
    await page.locator('#btn-mode-view').click();
    await expect(stage).toHaveAttribute('transform', before!);
    await expect(page.locator('#read-title')).toHaveText('清明雨');
    await page.locator('#related button').first().click();
    await expect(page.locator('#trails')).toBeVisible();
    await expect(page.locator('#read-title')).toHaveText('清明雨');
  });

  test('handles a larger public index without leaving a simulation or labels behind', async ({
    page,
  }) => {
    const data = await (await page.request.get(base + 'graph-data.json')).json();
    const copies = Array.from({ length: 10 }, (_, i) => '-' + i);
    const nodes = copies.flatMap((s) =>
      data.nodes.map((n: { id: string; title: string }) => ({
        ...n,
        id: n.id + s,
        title: n.title + s,
      })),
    );
    const links = copies.flatMap((s) =>
      data.links.map((l: { source: string; target: string }) => ({
        source: l.source + s,
        target: l.target + s,
      })),
    );
    await page.route('**/graph-data.json', (r) =>
      r.fulfill({ json: { nodes, links, trails: [], relations: [] } }),
    );
    await page.goto(base + '?view=map');
    await expect(page.locator('#graph circle')).toHaveCount(nodes.length);
    const visible = await page.locator('#graph text[visibility=visible]').count();
    expect(visible).toBeGreaterThan(0);
    expect(visible).toBeLessThan(nodes.length);
    await page.locator('#open-search').click();
    await page.locator('#graph-search').fill('清明雨-9');
    await page.locator('#graph-search').press('Enter');
    await expect(page.locator('#graph .active-selected text')).toHaveText('清明雨-9');
    await page.locator('#btn-catalog').click();
    await expect(page.locator('#graph g.node')).toHaveCount(0);
    await page.locator('#btn-mode-view').click();
    await expect(page.locator('#graph circle')).toHaveCount(nodes.length);
    await expect(page.locator('#graph .active-selected text')).toBeVisible();
  });
});

test.describe('Graph static reading', () => {
  test.skip(!enabled('graph'));
  test.use({ javaScriptEnabled: false });
  test('offers a complete first route and original links without scripts', async ({ page }) => {
    await page.goto(base);
    await expect(page.locator('#fallback article')).toHaveCount(5);
    await expect(page.locator('#fallback')).toContainText('还没写字的白纸');
    await expect(page.locator('#fallback article a').nth(3)).toHaveAttribute(
      'href',
      /fragments\/#240601-rain/,
    );
    const garden = await (await page.request.get(base + 'graph-data.json')).json();
    await expect(page.locator('#fallback .fallback-row')).toHaveCount(garden.nodes.length);
  });
});
