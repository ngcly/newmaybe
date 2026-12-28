import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from './test';
import { enabled } from './apps';

const graph = {
  nodes: [
    { id: 'a', title: '旧标题', group: 'notes', url: 'https://newmaybe.com/old' },
    { id: 'b', title: '另一个节点', group: 'posts', url: '' },
  ],
  links: [],
};

async function openGraph(page: Page) {
  await page.route('**/graph-data.json', (route) => route.fulfill({ json: graph }));
  await page.goto('http://127.0.0.1:4402/');
  await expect(page.locator('#graph circle')).toHaveCount(2);
}

test('Graph controls collapse to expose the canvas on mobile', async ({ page }, testInfo) => {
  test.skip(!enabled('graph'));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('http://127.0.0.1:4402/');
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
        nodes: [{ id: 'garden', title: '花园节点', group: 'notes' }],
        links: [],
      },
    }),
  );
  page.on('dialog', (dialog) => dialog.accept());
  await page.goto('http://127.0.0.1:4402/');
  await expect(page.locator('#graph circle')).toHaveCount(1);
  await page.locator('#btn-mode-sandbox').click();
  await page.locator('#import-json-file').setInputFiles({
    name: 'sandbox.json',
    mimeType: 'application/json',
    buffer: Buffer.from(
      JSON.stringify({
        nodes: [
          { id: 'a', title: '我的节点', group: 'notes' },
          { id: 'b', title: '另一个节点', group: 'posts' },
        ],
        links: [{ source: 'a', target: 'b' }],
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
  const bounds = await page.locator('#graph').boundingBox();
  const downloaded = page.waitForEvent('download');
  await page.locator('#btn-download-svg').click();
  const download = await downloaded;
  const source = await readFile((await download.path())!, 'utf8');
  expect(source).toContain(`viewBox="0 0 ${bounds!.width} ${bounds!.height}"`);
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
