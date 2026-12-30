import { test, expect, type Page } from './test';
import { enabled } from './apps';
import { readFile, writeFile } from 'node:fs/promises';
const base = 'http://127.0.0.1:4404/';
const main = 'http://127.0.0.1:4401';
const press = (p: Page, name: string) => p.getByRole('button', { name, exact: true }).click();
const saved = (p: Page) => expect(p.getByText('已保存到本机', { exact: true })).toBeVisible();
const go = (p: Page, n: number) => p.getByLabel('前往书页').selectOption(String(n));
async function prepare(page: Page) {
  await page.route(
    /^https?:\/\/(localhost:4321|newmaybe\.com)\/(all-content\.json|fonts\/.*)/,
    async (route) => {
      const path = new URL(route.request().url()).pathname;
      const response = await route.fetch({ url: main + path });
      await route.fulfill({
        response,
        headers: { ...response.headers(), 'access-control-allow-origin': '*' },
      });
    },
  );
  await page.addInitScript(() => {
    window.print = () => (document.body.dataset.printed = 'yes');
  });
}
async function startPrint(page: Page) {
  await press(page, '打印 / 存为 PDF');
  await expect(page.locator('body')).toHaveAttribute('data-printed', 'yes');
}
async function saveProof(page: Page, path: string) {
  await page.pdf({ path, preferCSSPageSize: true, printBackground: true, tagged: true });
}
const download = async (page: Page, name: string) => {
  const pending = page.waitForEvent('download');
  await press(page, name);
  return readFile((await (await pending).path())!);
};
test.describe('Studio books', () => {
  test.skip(!enabled('studio') || !enabled('main'));
  test.beforeEach(async ({ page }) => prepare(page));
  test('uses a real Lab ink PNG for an A5 cover and restores the bytes in a fresh context', async ({
    page,
    browser,
  }, info) => {
    test.skip(!enabled('lab'));
    page.on('dialog', (d) => d.accept());
    await page.goto('http://127.0.0.1:4407/ink-flow/?piece=rain');
    await expect(page.getByText('窗外的雨把城市洗得像一张还没写字的白纸。')).toBeVisible();
    await press(page, '纸上');
    const box = (await page.locator('#canvas').boundingBox())!;
    await page.mouse.move(box.x + box.width * 0.45, box.y + box.height * 0.72);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * 0.55, box.y + box.height * 0.51, { steps: 24 });
    await page.mouse.up();
    await press(page, '定格');
    await page.locator('#format').selectOption('cover');
    await expect(page.locator('#dimensions')).toContainText('1748 × 2480 px · 纸底');
    const pending = page.waitForEvent('download');
    await page.locator('#save-ink').click();
    const ink = await readFile((await (await pending).path())!);
    expect(ink.readUInt32BE(16)).toBe(1748);
    expect(ink.readUInt32BE(20)).toBe(2480);
    expect(ink.length).toBeLessThan(8 * 1024 * 1024);
    await writeFile(info.outputPath('ink.png'), ink);
    await page.goto(base);
    await press(page, '试排这本书');
    await press(page, '版式');
    await page.locator('.palette summary').click();
    await page
      .locator('input[type=file]')
      .setInputFiles({ name: '咸宁.png', mimeType: 'image/png', buffer: ink });
    const same = (p: Page) =>
      p.locator('img.cover-photo').evaluate((img: HTMLImageElement) => img.src);
    await expect(page.locator('img.cover-photo')).toBeVisible();
    const source = await same(page);
    expect(Buffer.from(source.split(',')[1], 'base64').equals(ink)).toBe(true);
    await saved(page);
    await page
      .locator('.sheet')
      .first()
      .screenshot({ path: info.outputPath('cover.png') });
    await press(page, '我的作品');
    const buffer = await download(page, '完整备份');
    const fresh = await browser.newPage();
    try {
      await prepare(fresh);
      fresh.on('dialog', (d) => d.accept());
      await fresh.goto(base + '?tab=library');
      await fresh
        .getByLabel('选择工坊备份')
        .setInputFiles({ name: 'desk.json', mimeType: 'application/json', buffer });
      await expect(fresh.getByRole('status')).toContainText('已导入 1 份独立作品');
      await fresh.locator('.row-title').click();
      await expect(fresh.locator('img.cover-photo')).toBeVisible();
      expect((await same(fresh)) === source).toBe(true);
    } finally {
      await fresh.close();
    }
  });
  test('prints a real eight-page edition and repairs a broken spread after reordering', async ({
    page,
  }, info) => {
    await page.goto(base);
    await press(page, '试排这本书');
    await expect(page.locator('.bind-heading')).toContainText('8 页');
    await expect(page.getByLabel('作品名称')).toHaveValue('雨落在两首诗之间');
    await press(page, '收入作品库');
    await saved(page);
    await page.reload();
    await expect(page.locator('.bind-heading')).toContainText('8 页');
    await expect(page.getByRole('button', { name: '打印 / 存为 PDF' })).toBeEnabled();
    await writeFile(info.outputPath('rain.json'), await download(page, '备份'));
    await press(page, '关闭');
    await page.screenshot({ path: info.outputPath('cover.png'), fullPage: true });
    await press(page, '对页');
    await go(page, 4);
    await expect(page.locator('.spread [data-page="4"]')).toContainText('窗外的雨把城市');
    await expect(page.locator('.spread [data-page="5"]')).toContainText('风却不是你。');
    await page.screenshot({ path: info.outputPath('spread.png'), fullPage: true });
    await startPrint(page);
    await saveProof(page, info.outputPath('rain.pdf'));
    await expect(page.locator('.print-book')).toHaveCount(0);
    await press(page, '下移 记忆里的雨巷');
    await expect(page.locator('.book-issues')).toContainText('对页');
    await expect(page.getByRole('button', { name: '打印 / 存为 PDF' })).toBeDisabled();
    await press(page, '上移 记忆里的雨巷');
    await expect(page.locator('.book-issues')).toHaveCount(0);
    await press(page, '版式');
    await page.getByLabel('手写页', { exact: true }).uncheck();
    await expect(page.locator('.bind-heading')).toContainText('7 页');
    await saved(page);
    await page.reload();
    await expect(page.locator('.bind-heading')).toContainText('7 页');
    await expect(page.getByRole('button', { name: '打印 / 存为 PDF' })).toBeEnabled();
    for (const width of [320, 390, 768]) {
      await page.setViewportSize({ width, height: 844 });
      await go(page, 5);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
      if (width === 390)
        await page.screenshot({ path: info.outputPath('phone.png'), fullPage: true });
    }
  });
  test('paginates a long story and preserves all paragraph text in print', async ({
    page,
  }, info) => {
    await page.goto(base + '?tab=book');
    await page.getByLabel('作品名称').fill('故事集');
    await press(page, '站内');
    await page.getByLabel('查找篇目').fill('清明雨');
    await page.getByRole('checkbox', { name: /^清明雨 散文/ }).check();
    await press(page, '加入本册（1）');
    const total = await page.getByLabel('前往书页').locator('option').count();
    expect(total).toBeGreaterThan(20);
    await saved(page);
    await go(page, 4);
    await page.screenshot({ path: info.outputPath('story.png'), fullPage: true });
    await startPrint(page);
    const proof = (await page.locator('.print-book .print-line').allTextContents()).join('');
    const source = await (await page.request.get(main + '/all-content.json')).json();
    const story = source.find((row: { id: string }) => row.id === 'posts/qingming_rain');
    expect(proof.replace(/\s/g, '')).toBe(story.content.replace(/\s/g, ''));
    await saveProof(page, info.outputPath('story.pdf'));
  });

  test('upgrades a v1 library, binds an existing draft and flags an overflowing cover before printing', async ({
    page,
  }) => {
    // Seed the previous schema in this test's empty origin before opening the app.
    await page.goto(base + 'offline.js');
    await page.evaluate(
      () =>
        new Promise<void>((resolve, reject) => {
          const request = indexedDB.open('newmaybe.studio', 1);
          request.onerror = () => reject(request.error);
          request.onupgradeneeded = () => {
            const db = request.result;
            const row = {
              id: crypto.randomUUID(),
              kind: 'manuscript',
              rev: 3,
              created: 100,
              updated: 200,
              state: 'normal',
              title: '旧稿',
              author: '阿青',
              source: '',
            };
            db.createObjectStore('index').put(row, row.id);
            db.createObjectStore('imports');
            db.createObjectStore('works').put(
              {
                ...row,
                body: '屋檐下一场雨。',
                genre: '诗歌',
                date: '2025-08-01',
                location: '',
                mood: '',
                tags: '',
                comment: '私人想法',
                prompt: '',
                showComment: true,
                style: 'paper',
                ratio: '9:16',
                align: 'center',
                scale: 2,
                card: 'fragment',
                subtitle: '',
                stamp: '',
                watermark: '',
              },
              row.id,
            );
          };
          request.onsuccess = () => {
            request.result.close();
            resolve();
          };
        }),
    );
    await page.goto(base + '?tab=book');
    await page.getByRole('checkbox', { name: /旧稿/ }).check();
    await press(page, '加入本册（1）');
    await expect(page.locator('.book-text')).toContainText('屋檐下一场雨。');
    await page.getByLabel('作品名称').fill('过长的题签'.repeat(10));
    await press(page, '打印 / 存为 PDF');
    await expect(page.locator('.book-issues')).toContainText('第 1 页 · 文字超出纸面');
    await expect(page.locator('body')).not.toHaveAttribute('data-printed', 'yes');
    await page.locator('.book-issues button').first().click();
    await expect(page.getByLabel('前往书页')).toHaveValue('1');
    await page.getByLabel('作品名称').fill('旧日小集');
    await expect(page.locator('.book-issues')).toHaveCount(0);
    await saved(page);
    await startPrint(page);
    await expect(page.locator('.print-book')).not.toContainText('私人想法');
    await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
    await press(page, '我的作品');
    page.once('dialog', (d) => d.accept());
    const { items } = JSON.parse((await download(page, '完整备份')).toString());
    expect(items).toHaveLength(2);
    expect(items.find((w: { kind: string }) => w.kind === 'manuscript')).toMatchObject({
      title: '旧稿',
      rev: 3,
      comment: '私人想法',
    });
  });

  test('compares revisions, keeps private notes out and edits a vertical excerpt independently', async ({
    page,
  }, info) => {
    await page.goto(base + '?tab=manuscript');
    await page.getByLabel('作品名称').fill('诗行');
    await page.locator('#manuscript').fill('一场雨，12月。\nA 小路！\n\n天亮了。');
    await page.getByLabel(/私人批注/).fill('不能导出');
    await saved(page);
    await press(page, '收入新文集 ↗');
    await page.getByLabel('作品名称').fill('一本小诗');
    await saved(page);
    await press(page, '编辑 诗行');
    await page.getByLabel('短诗竖排').check();
    await saved(page);
    await expect(page.locator('.columns')).toContainText('一场雨');
    await expect(page.locator('.columns span')).toHaveText('12');
    await page.screenshot({ path: info.outputPath('vertical.png'), fullPage: true });
    expect((await download(page, '备份')).toString()).not.toContain('不能导出');
    await press(page, '文字原稿');
    await page.locator('#manuscript').fill('原稿改了');
    await saved(page);
    await press(page, '编一本书');
    await press(page, '编辑 诗行');
    await expect(page.getByLabel('书中正文')).toHaveValue(/一场雨/);
    await press(page, '原稿有新版 · 查看差异');
    await expect(page.locator('.revision')).toContainText('原稿改了');
    await press(page, '更新此篇');
    await expect(page.getByLabel('书中正文')).toHaveValue('原稿改了');
    await page.getByLabel('书中正文').fill('书中的文字');
    await saved(page);
    await press(page, '文字原稿');
    await expect(page.locator('#manuscript')).toHaveValue('原稿改了');
  });
  test('restores a book with image, print settings and seal in another browser and refuses broken archives', async ({
    page,
    browser,
  }, info) => {
    page.on('dialog', (d) => d.accept(d.type() === 'prompt' ? '旧纸' : undefined));
    await page.goto(base);
    await press(page, '试排这本书');
    await press(page, '版式');
    await page.locator('.palette summary').click();
    await page.getByLabel('纸色').selectOption('杏笺');
    await page.getByLabel('全书字号').selectOption('14');
    const encoded = await page.evaluate(() => {
      const c = document.createElement('canvas');
      c.width = 240;
      c.height = 360;
      const g = c.getContext('2d')!;
      g.fillStyle = 'teal';
      g.fillRect(0, 0, 240, 360);
      g.fillStyle = 'orange';
      g.fillRect(40, 30, 100, 48);
      return c.toDataURL();
    });
    const photo = page.locator('input[type=file]');
    await photo.setInputFiles({
      name: 'bad.png',
      mimeType: 'image/png',
      buffer: Buffer.from('not a picture'),
    });
    await expect(page.getByRole('status')).toContainText('图片');
    await photo.setInputFiles({
      name: '试印.png',
      mimeType: 'image/png',
      buffer: Buffer.from(encoded.split(',')[1], 'base64'),
    });
    await expect(page.locator('img.cover-photo')).toHaveAttribute('src', encoded);
    await saved(page);
    await press(page, '存为印章');
    await expect(page.getByText('印章 · 雨', { exact: true })).toBeVisible();

    await press(page, '存为版式');
    await expect(page.getByText('版式 · 旧纸', { exact: true })).toBeVisible();
    const single = JSON.parse((await download(page, '备份')).toString());
    expect(single.files).toHaveLength(1);
    await press(page, '共享素材资产画廊');
    await page
      .locator('.work-row')
      .filter({ hasText: '试印.png' })
      .getByText('删除', { exact: true })
      .click();
    await expect(page.getByRole('status')).toContainText('雨落在两首诗之间');
    await press(page, '我的作品');
    const full = await download(page, '完整备份');
    const fresh = await browser.newPage();
    await prepare(fresh);
    fresh.on('dialog', (d) => d.accept());
    await fresh.goto(base + '?tab=library');
    await expect(fresh.locator('.row-title')).toHaveCount(0);
    const restore = async (buffer: Buffer) =>
      fresh
        .getByLabel('选择工坊备份')
        .setInputFiles({ name: 'desk.json', mimeType: 'application/json', buffer });
    const corrupt = JSON.parse(full.toString());
    expect(corrupt.files).toHaveLength(3);
    const id = corrupt.items[0].image;
    const file = corrupt.files.find((v: { meta: { id: string } }) => v.meta.id === id);
    file.data = file.data.slice(0, -8) + 'AABBCCDD';
    await restore(Buffer.from(JSON.stringify(corrupt)));
    await expect(fresh.getByRole('status')).toContainText('恢复失败');
    await expect(fresh.locator('.row-title')).toHaveCount(0);
    await restore(full);
    await expect(fresh.getByRole('status')).toContainText('已导入 1 份独立作品');
    delete file.data;
    await restore(Buffer.from(JSON.stringify(corrupt)));
    await expect(fresh.getByRole('status')).toContainText('恢复失败');
    await expect(fresh.locator('.row-title')).toHaveCount(1);
    await fresh.locator('.row-title').click();
    await expect(fresh.locator('img.cover-photo')).toHaveAttribute('src', encoded);
    await expect(fresh.locator('.sheet')).toHaveAttribute('data-paper', '杏笺');
    await expect(fresh.locator('.upright i')).toHaveText('雨');
    await fresh.evaluate(async () => {
      await navigator.serviceWorker.ready;
    });
    await fresh.context().setOffline(true);
    await fresh.reload({ waitUntil: 'domcontentloaded' });
    await expect(fresh.locator('img.cover-photo')).toHaveAttribute('src', encoded);
    await go(fresh, 3);
    await expect(fresh.locator('.book-text')).toHaveCSS('font-size', '14px');
    await go(fresh, 1);
    await expect(fresh.locator('.cover-photo')).toHaveAttribute('src', encoded);
    const copy = JSON.parse((await download(fresh, '备份')).toString());
    expect(copy.items[0].image).not.toBe(id);
    expect(copy.items[0].image).toBe(copy.files[0].meta.id);
    expect(copy.items[0].book.items).toEqual(single.items[0].book.items);
    await fresh.screenshot({ path: info.outputPath('with-photo.png'), fullPage: true });
    await fresh.close();
  });
});
