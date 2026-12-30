import { readFile, writeFile } from 'node:fs/promises';
import { unzipSync } from 'fflate';
import { expect, test, type Page } from './test';
import { enabled } from './apps';
const root = 'http://127.0.0.1:4404/';
const saved = async (page: Page) =>
  expect(page.getByText('已保存到本机', { exact: true })).toBeVisible();
async function download(page: Page, name: string) {
  const next = page.waitForEvent('download');
  await page.getByRole('button', { name, exact: true }).first().click();
  const file = await next;
  return readFile((await file.path())!);
}
const gotoLibrary = async (page: Page) =>
  page.getByRole('button', { name: '我的作品', exact: true }).click();
const openWork = async (page: Page, name: string) =>
  page.locator('.row-title').filter({ hasText: name }).first().click();

test.describe('Studio library', () => {
  test.skip(!enabled('studio'));
  test('keeps arrivals separate, restores settings and uses new IDs for backups', async ({
    page,
  }, info) => {
    page.on('dialog', (d) => d.accept());
    await page.goto(root);
    await expect(page.getByRole('heading', { name: '从一页白纸开始' })).toBeVisible();
    await page.screenshot({ path: info.outputPath('home.png'), fullPage: true });
    await page.goto(root + '?tab=card#draft=第一份稿件');
    await page.getByLabel('作品名称').fill('第一张卡');
    await page.getByRole('button', { name: '竹青' }).click();
    await page.getByRole('button', { name: '3 倍' }).click();
    await saved(page);
    await page.goto(root + '?tab=card#draft=第二份稿件');
    await expect(page.locator('#card-frag-content')).toHaveValue('第二份稿件');
    await page.getByLabel('作品名称').fill('另一张卡');
    await saved(page);
    await gotoLibrary(page);
    await expect(page.locator('.row-title')).toHaveCount(2);
    await openWork(page, '第一张卡');
    await expect(page.locator('#card-frag-content')).toHaveValue('第一份稿件');
    await expect(page.getByRole('button', { name: '竹青' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expect(page.locator('canvas')).toHaveAttribute('width', '2400');
    await gotoLibrary(page);
    await page.reload();
    const data = await download(page, '完整备份');
    expect(JSON.parse(data.toString()).items).toHaveLength(2);
    const restore = (buffer: Buffer) =>
      page
        .getByLabel('选择工坊备份')
        .setInputFiles({ name: 'works.json', mimeType: 'application/json', buffer });
    await restore(Buffer.from('{"format":0}'));
    await expect(page.getByRole('status')).toContainText('恢复失败');
    await expect(page.locator('.row-title')).toHaveCount(2);
    await restore(data);
    await expect(page.locator('.row-title')).toHaveCount(4);
    const again = JSON.parse((await download(page, '完整备份')).toString());
    expect(new Set(again.items.map((x: { id: string }) => x.id)).size).toBe(4);
  });
  test('imports the four old slots atomically, leaves broken data intact and deduplicates retries', async ({
    page,
  }) => {
    await page.goto(root);
    await page.evaluate(() => {
      const key = (s: string) => 'newmaybe:studio:draft:' + s + ':v2';
      localStorage.setItem(
        key('fragment'),
        JSON.stringify({
          pubDate: '2025-01-01',
          content: '旧的念头',
          mood: '晴',
          location: '咸宁',
        }),
      );
      localStorage.setItem(key('excerpt'), '{bad');
      localStorage.setItem(
        key('poster'),
        JSON.stringify({
          title: '旧海报',
          author: '林',
          subtitle: '2025',
          quote: '雨',
          watermark: '雨',
          theme: 'paper',
          align: 'center',
          ratio: '4:3',
        }),
      );
      localStorage.setItem(key('formatter'), '旧输入\n第二段');
    });
    await page.reload();
    const migrate = page.getByRole('button', { name: '迁入作品库' });
    await expect(migrate).toBeVisible();
    await page.evaluate(() => {
      const put = IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put = function (...args: Parameters<IDBObjectStore['put']>) {
        if (this.name === 'index') {
          IDBObjectStore.prototype.put = put;
          throw new Error('interrupted');
        }
        return put.apply(this, args);
      };
    });
    await migrate.click();
    await expect(page.getByRole('status')).toContainText('未完成');
    await page.reload();
    await expect(page.locator('.row-title')).toHaveCount(0);
    await migrate.click();
    await expect(page.locator('.row-title')).toHaveCount(3);
    expect(
      await page.evaluate(() => localStorage.getItem('newmaybe:studio:draft:excerpt:v2')),
    ).toBe('{bad');
    expect(
      await page.evaluate(() => localStorage.getItem('newmaybe:studio:draft:fragment:v2')),
    ).toBeNull();
    await page.evaluate(() => {
      localStorage.setItem('newmaybe:studio:draft:formatter:v2', '旧输入\n第二段');
      localStorage.setItem(
        'newmaybe:studio:draft:excerpt:v2',
        JSON.stringify({
          content: '旧摘录',
          pubDate: '2026-06-14',
          author: '某人',
          source: '书',
          comment: '随感',
          tags: '诗',
        }),
      );
    });
    await page.reload();
    await migrate.click();
    await expect(page.locator('.row-title')).toHaveCount(4);
    await expect(migrate).toHaveCount(0);
    await openWork(page, '拾遗');
    await expect(page.locator('#card-exc-author')).toHaveValue('某人');
  });
  test('derives selected images from a whole poem and exports intact numbered PNGs', async ({
    page,
  }, info) => {
    const article = await readFile('packages/content/posts/rainy_alley_remembered.md', 'utf8');
    const poem = article.split('---')[2].trim().replace(/ +\n/g, '\n');
    await page.goto(root + '?tab=manuscript');
    await page.getByLabel('作品名称').fill('记忆里的雨巷');
    await page.getByLabel('日期').fill('2025-10-10');
    await page.locator('#manuscript').fill(poem);
    await page.getByLabel(/私人批注/).fill('不进入图稿');
    await saved(page);
    await page.screenshot({ path: info.outputPath('writer.png'), fullPage: true });
    await page
      .locator('#manuscript')
      .evaluate((el: HTMLTextAreaElement) => el.setSelectionRange(0, el.value.indexOf('\n\n')));
    await page.getByText('使用选段', { exact: true }).click();
    await page.getByText('做卡片 ↗', { exact: true }).click();
    await expect(page.locator('.selection p')).toContainText('微凉');
    await expect(page.locator('.selection p')).not.toContainText('书卷');
    await expect(page.locator('#card-frag-content')).toHaveValue(poem);
    await page.getByText('恢复全文', { exact: true }).click();
    await expect(page.locator('.print-pane')).toContainText('分为 2 张');
    await saved(page);
    await page.screenshot({ path: info.outputPath('group.png'), fullPage: true });
    const zip = unzipSync(await download(page, '导出全部组图 ZIP'));
    expect(Object.keys(zip)).toEqual(['001.png', '002.png']);
    const seen = [];
    for (const [i, entry] of Object.values(zip).entries()) {
      const png = Buffer.from(entry);
      expect(png.readUInt32BE(16)).toBe(1600);
      expect(png.readUInt32BE(20)).toBe(1000);
      await writeFile(info.outputPath('verse' + i + '.png'), png);
      if (i) await page.getByText('下一张 →').click();
      await expect(page.locator('.print-pane .proof-copy')).toContainText(i ? '书卷' : '微凉');
      seen.push((await page.locator('.print-pane .proof-copy').textContent())!);
      // PNG encoders can differ. Compare decoded RGBA values against the actual preview.
      const differences = await page
        .locator('canvas')
        .evaluate(async (el: HTMLCanvasElement, data) => {
          const image = new Image();
          image.src = 'data:image/png;base64,' + data;
          await image.decode();
          const rendered = document.createElement('canvas');
          rendered.width = el.width;
          rendered.height = el.height;
          const ctx = rendered.getContext('2d')!;
          ctx.drawImage(image, 0, 0);
          const actual = ctx.getImageData(0, 0, el.width, el.height).data;
          const ref = el.getContext('2d')!.getImageData(0, 0, el.width, el.height).data;
          let changed = 0,
            max = 0;
          for (let n = 0; n < ref.length; n++)
            if (ref[n] !== actual[n]) {
              changed++;
              max = Math.max(max, Math.abs(ref[n] - actual[n]));
            }
          return { changed, max };
        }, png.toString('base64'));
      expect(differences).toEqual({ changed: 0, max: 0 });
    }
    expect(seen.join('\n\n')).toBe(poem);
    expect((await download(page, '备份')).toString()).not.toContain('不进入图稿');
    await page.locator('#card-frag-content').fill('独立图稿');
    await saved(page);
    await page.locator('.parent-link').click();
    await expect(page.locator('#manuscript')).toHaveValue(poem);
    await expect(page.getByLabel(/私人批注/)).toHaveValue('不进入图稿');
  });
  test('keeps temporary work out of storage and hides stale mixed text', async ({ page }, info) => {
    for (const width of [320, 390, 768]) {
      await page.setViewportSize({ width, height: 820 });
      await page.goto(root);
      await expect(page.locator('.desk')).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
      if (width === 390)
        await page.screenshot({ path: info.outputPath('mobile.png'), fullPage: true });
    }
    await page.getByLabel('仅本次使用').check();
    await page.getByRole('button', { name: '新建中英文混排优化' }).click();
    await page.locator('#manuscript').fill('第一行A\n第二行B');
    await page.getByText('一键洗练排版').click();
    await page.getByRole('checkbox').last().uncheck();
    await page.getByText('应用所选修改').click();
    await expect(page.locator('#manuscript')).toHaveValue('第一行 A\n第二行B');
    await page.getByText('撤销排版').click();
    await expect(page.locator('#manuscript')).toHaveValue('第一行A\n第二行B');
    await page.getByText('一键洗练排版').click();
    await page.locator('#manuscript').fill('别的内容');
    await expect(page.getByLabel('排版结果')).toHaveCount(0);
    await page.reload();
    await expect(page.locator('.row-title')).toHaveCount(0);
    await expect(page.getByText('这里还没有作品。')).toBeVisible();
  });

  test('guards stale writes without a channel and retains a separate copy', async ({
    page,
    context,
  }) => {
    await page.goto(root + '?tab=manuscript');
    await page.getByLabel('作品名称').fill('初稿');
    await page.locator('#manuscript').fill('第一版');
    await saved(page);
    const other = await context.newPage();
    await other.route(/^https:\/\/fonts\./, (r) => r.abort());
    await other.addInitScript(() =>
      Object.defineProperty(window, 'BroadcastChannel', { value: undefined }),
    );
    await other.goto(root);
    await openWork(other, '初稿');
    await expect(other.locator('#manuscript')).toHaveValue('第一版');
    await page.locator('#manuscript').fill('新版');
    await saved(page);
    await other.locator('#manuscript').fill('旧页面的新内容');
    await expect(other.getByRole('alert')).toContainText(/更新或删除|更改或删除/);
    await other.getByText('另存副本', { exact: true }).click();
    await saved(other);
    await gotoLibrary(other);
    await expect(other.locator('.row-title')).toHaveCount(2);
    await other.getByRole('button', { name: '初稿', exact: true }).click();
    await expect(other.locator('#manuscript')).toHaveValue('新版');
    await gotoLibrary(other);
    await openWork(other, '副本');
    await expect(other.locator('#manuscript')).toHaveValue('旧页面的新内容');
  });
  test('archives, restores and prevents a deleted work from being recreated by another tab', async ({
    page,
    context,
  }) => {
    page.on('dialog', (d) => d.accept());
    await page.goto(root + '?tab=manuscript');
    await page.getByLabel('作品名称').fill('可恢复稿件');
    await saved(page);
    await gotoLibrary(page);
    const click = async (name: string) => page.getByRole('button', { name, exact: true }).click();
    const more = async (name: string) => {
      await page.locator('.work-row summary').click();
      await click(name);
      await expect(page.locator('.work-row')).toHaveCount(0);
    };
    await more('归档');
    await click('已归档');
    await more('移入废纸篓');
    await click('废纸篓');
    await click('恢复');
    await expect(page.locator('.work-row')).toHaveCount(0);
    await click('作品');
    const other = await context.newPage();
    await other.route(/^https:\/\/fonts\./, (r) => r.abort());
    await other.goto(root);
    await openWork(other, '可恢复稿件');
    await saved(other);
    await more('移入废纸篓');
    await click('废纸篓');
    await click('永久删除');
    await expect(page.locator('.work-row')).toHaveCount(0);
    await expect(other.getByRole('alert')).toContainText('删除');
    await other.locator('#manuscript').fill('编辑也不能使删除失效');
    await other.getByText('另存副本', { exact: true }).click();
    await saved(other);
    await page.reload();
    await expect(page.locator('.row-title')).toHaveCount(1);
    await expect(page.locator('.row-title')).toContainText('副本');
  });
  test('passes real Main selected text as a fragment with persistent attribution', async ({
    page,
    context,
  }) => {
    test.skip(!enabled('main'));
    await context.route('http://localhost:4326/**', (r) =>
      r.fulfill({ body: 'studio', contentType: 'text/html' }),
    );
    await page.goto('http://127.0.0.1:4401/writing/rainy_alley_remembered/');
    const first = page.locator('article .prose p').first();
    await first.scrollIntoViewIfNeeded();
    const text = await first.evaluate((el) => {
      const range = document.createRange();
      range.selectNodeContents(el);
      const selection = getSelection()!;
      selection.removeAllRanges();
      selection.addRange(range);
      return selection.toString().trim();
    });
    expect(text).toContain('油纸伞');
    const wait = page.waitForEvent('popup');
    await page.locator('#selCardBtn').click();
    const popup = await wait;
    await popup.waitForLoadState();
    const url = new URL(popup.url());
    await popup.close();
    expect(url.search).toBe('?tab=card');
    expect(new URLSearchParams(url.hash.slice(1)).get('draft')).toBe(text);
    await page.goto(root + url.search + url.hash);
    await expect(page.locator('#card-exc-content')).toHaveValue(text);
    await expect(page.locator('#card-exc-author')).toHaveValue('newmaybe');
    await expect(page.locator('#card-exc-source')).toHaveValue('《记忆里的雨巷》');
    await expect(page).toHaveURL(root);
    await page.getByRole('button', { name: '3 倍' }).click();
    await saved(page);
    await page.reload();
    await expect(page.locator('canvas')).toHaveAttribute('width', '2400');
    await expect(page.getByRole('link', { name: /读原文/ })).toHaveAttribute(
      'href',
      'http://localhost:4321/writing/rainy_alley_remembered/',
    );
    await expect(page.getByLabel('引文来源')).toContainText('2025-10-10');
    await page.locator('#card-exc-content').fill('改写句子');
    await page.getByText('标作改写', { exact: true }).click();
    await expect(page.locator('#card-exc-author')).toHaveValue('');
    await expect(page.locator('#card-exc-source')).toHaveValue('据newmaybe《记忆里的雨巷》改写');
    page.once('dialog', (d) => d.accept());
    await page.getByText('恢复来稿', { exact: true }).click();
    await expect(page.locator('#card-exc-content')).toHaveValue(text);
    await expect(page.locator('#card-exc-author')).toHaveValue('newmaybe');
    await saved(page);
  });
  test('keeps prompts separate and hands off to Lab via a fragment', async ({ page }) => {
    await page.route('**/all-content.json', (r) =>
      r.fulfill({
        json: [{ title: '山风', content: '松下听风', type: 'posts', category: '诗歌' }],
        headers: { 'Access-Control-Allow-Origin': '*' },
      }),
    );
    await page.route('**/api/security', (r) => r.abort());
    await page.route('**/api/chat', (r) => r.abort());
    await page.goto(root + '?tab=inspiration');
    await expect(page.getByText('松下听风')).toBeVisible();
    await page.getByRole('button', { name: '生成命题' }).click();
    const target = new URL(
      (await page.getByRole('link', { name: /禅意写作/ }).getAttribute('href'))!,
    );
    expect(target.search).toBe('');
    const prompt = new URLSearchParams(target.hash.slice(1)).get('prompt')!;
    expect(prompt).toContain('山中小屋');
    if (enabled('lab')) {
      const writer = await page.context().newPage();
      await writer.goto('http://127.0.0.1:4407' + target.pathname + target.hash);
      await expect(writer.locator('#question')).toHaveText(prompt);
      await expect(writer.locator('#editor')).toHaveValue('');
      await expect(writer).not.toHaveURL(/prompt=|draft=/);
      await writer.close();
    }
    await page.getByText('保存题目', { exact: true }).click();
    await saved(page);
    await page.reload();
    await expect(page.locator('blockquote')).toContainText(prompt);
    await expect(page.locator('#manuscript')).toHaveValue('');
  });
  test('reopens two posters, two cards and an independent formatter, including denied clipboard', async ({
    page,
  }) => {
    await page.addInitScript(() =>
      Object.defineProperty(navigator, 'clipboard', {
        value: { writeText: () => Promise.reject(Error('denied')) },
      }),
    );
    await page.goto(root + '?tab=poster');
    await page.locator('#poster-title').fill('纸上标题');
    await page.locator('#poster-quote').fill('风起');
    await page.getByRole('button', { name: /^4:3 / }).click();
    await saved(page);
    const original = await download(page, '下载海报 PNG');
    expect(original.readUInt32BE(16)).toBe(960);
    expect(original.readUInt32BE(20)).toBe(720);
    await gotoLibrary(page);
    await page.getByRole('button', { name: '复制', exact: true }).click();
    await saved(page);
    await expect(page.getByLabel('作品名称')).toHaveValue('纸上标题 · 副本');
    await expect(page.locator('#poster-title')).toHaveValue('纸上标题');
    expect((await download(page, '下载海报 PNG')).equals(original)).toBe(true);
    await page.locator('#poster-quote').fill('云涌');
    await page.getByRole('button', { name: /^1:1 / }).click();
    await saved(page);
    for (const text of ['一念', '再念']) {
      await page.goto(root + '?tab=card');
      await page.getByLabel('作品名称').fill(text);
      await page.locator('#card-frag-content').fill(text + '正文');
      await page.locator('#card-frag-location').fill('咸宁');
      await page.getByText('复制 Markdown', { exact: true }).click();
      await expect(page.getByLabel('手动复制 Markdown')).toHaveValue(/location: .*咸宁/);
      await expect(page.getByRole('status').filter({ hasText: '复制失败' })).toBeVisible();
      await saved(page);
    }
    await page.getByRole('button', { name: '拾遗', exact: true }).click();
    await page.locator('#card-exc-author').fill('某人');
    await page.locator('#card-exc-source').fill('某书');
    await page.locator('#card-exc-comment').fill('不随卡片');
    await page.getByLabel(/随感随卡片/).uncheck();
    await page.getByText('复制 Markdown', { exact: true }).click();
    await expect(page.getByLabel('手动复制 Markdown')).toHaveValue(
      /author: .*某人[\s\S]*source: .*某书/,
    );
    await expect(page.getByLabel('手动复制 Markdown')).not.toHaveValue(/不随卡片/);
    await saved(page);
    await page.goto(root + '?tab=formatter');
    await page.locator('#manuscript').fill('文字A');
    await saved(page);
    await gotoLibrary(page);
    await page.reload();
    await expect(page.locator('.row-title')).toHaveCount(5);
    await openWork(page, '副本');
    await expect(page.locator('#poster-quote')).toHaveValue('云涌');
    await expect(page.locator('canvas')).toHaveAttribute('width', '800');
    await gotoLibrary(page);
    await page.getByRole('button', { name: '纸上标题', exact: true }).click();
    await expect(page.locator('#poster-quote')).toHaveValue('风起');
    await expect(page.locator('canvas')).toHaveAttribute('width', '960');
    await gotoLibrary(page);
    await openWork(page, '一念');
    await expect(page.locator('#card-frag-content')).toHaveValue('一念正文');
    await gotoLibrary(page);
    await openWork(page, '再念');
    await expect(page.locator('#card-exc-content')).toHaveValue('再念正文');
    await gotoLibrary(page);
    await openWork(page, '混排稿');
    await expect(page.locator('#manuscript')).toHaveValue('文字A');
  });
});
