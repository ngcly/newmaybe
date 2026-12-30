import { expect, test } from './test';
import { enabled } from './apps';

test('Studio distinguishes fallback prompts from AI output', async ({ page }) => {
  test.skip(!enabled('studio'));
  await page.route('**/api/security', (route) => route.fulfill({ status: 503, json: {} }));
  await page.route('**/sdk.jinrishici.com/**', (route) => route.abort());
  await page.goto('http://127.0.0.1:4404/?tab=inspiration');
  await page.getByRole('button', { name: '生成命题', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('暂不可用');
  await expect(page.getByText('随笔 · 备用命题')).toBeVisible();
  await expect(page.getByText('随笔 · 由 AI 生成')).toHaveCount(0);
});

test('Poster title stays inside the canvas and warns about truncation', async ({ page }) => {
  test.skip(!enabled('studio'));
  await page.addInitScript(() => {
    const draw = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function (text, x, y, maxWidth) {
      if (text.startsWith('长标题')) {
        const width = this.measureText(text).width;
        const left = this.textAlign === 'center' ? x - width / 2 : x;
        this.canvas.dataset.headingLeft = String(left);
        this.canvas.dataset.headingRight = String(left + width);
      }
      if (maxWidth === undefined) draw.call(this, text, x, y);
      else draw.call(this, text, x, y, maxWidth);
    };
  });
  await page.goto('http://127.0.0.1:4404/?tab=poster');
  await page.getByPlaceholder('海报大标题...').fill('长标题'.repeat(40));
  for (const ratio of ['1:1', '9:16']) {
    await page.getByRole('button', { name: new RegExp(`^${ratio} `) }).click();
    await expect(page.getByRole('status').filter({ hasText: '标题' })).toContainText('缩小');
    const bounds = await page.locator('canvas').evaluate((canvas) => ({
      left: Number(canvas.dataset.headingLeft),
      right: Number(canvas.dataset.headingRight),
      width: Number(canvas.getAttribute('width')),
    }));
    expect(bounds.left).toBeGreaterThanOrEqual(79.9);
    expect(bounds.right).toBeLessThanOrEqual(bounds.width - 79.9);
  }
});

test('Studio compact tools and preview remain reachable on mobile', async ({ page }, testInfo) => {
  test.skip(!enabled('studio'));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('http://127.0.0.1:4404/?tab=poster');
  await expect(page.getByRole('combobox', { name: '创作工具' })).toBeInViewport();
  // Preview-first layout: the poster sits above the controls, no jump link needed.
  await expect(page.locator('#poster-preview')).toBeInViewport();
  await page.screenshot({ path: testInfo.outputPath('studio-mobile-preview.png') });
  await page.getByRole('combobox', { name: '创作工具' }).selectOption('formatter');
  await expect(page.getByRole('heading', { name: '中英文混排排版优化' })).toBeVisible();
});

test('Studio asset gallery exposes real URLs and complete usable snippets', async ({ page }) => {
  test.skip(!enabled('studio'));
  await page.goto('http://127.0.0.1:4404/?tab=assets');
  const links = page.getByRole('link', { name: '查看素材', exact: true });
  await expect(links).toHaveCount(2);
  await expect(links.nth(0)).toHaveAttribute('href', /\/og-default\.png$/);
  await expect(links.nth(1)).toHaveAttribute('href', /\/favicon\.svg$/);
  const code = await page.locator('code').allTextContents();
  expect(code.join('\n')).not.toMatch(/\/public\/|node_modules\/|\.\.\./);
  const noise = code.find((value) => value.startsWith('background-image:'))!;
  expect(decodeURIComponent(noise)).toContain('<svg xmlns="http://www.w3.org/2000/svg"');
  expect(decodeURIComponent(noise)).toContain('</svg>');
});

for (const tool of ['card', 'poster'] as const) {
  test(`Studio preserves imported ${tool} edits across tool switches`, async ({ page }) => {
    test.skip(!enabled('studio'));
    await page.goto(`http://127.0.0.1:4404/?${tool === 'card' ? 'content' : 'quote'}=原始导入`);
    const editor = page.locator('textarea:visible').first();
    await editor.fill('修改后必须保留的草稿');
    await page.getByRole('button', { name: '中英文混排优化', exact: true }).click();
    await page
      .getByRole('button', {
        name: tool === 'card' ? '念头/拾遗卡片生成器' : '新可能排版封面海报',
        exact: true,
      })
      .click();
    await expect(editor).toHaveValue('修改后必须保留的草稿');
    await expect(page.getByText('已保存到本机', { exact: true })).toBeVisible();
    await page.reload();
    if (tool === 'card')
      await page.getByRole('button', { name: '念头/拾遗卡片生成器', exact: true }).click();
    await expect(editor).toHaveValue('修改后必须保留的草稿');
  });
}

for (const [tab, label] of [
  ['card', '念头/拾遗卡片生成器'],
  ['poster', '新可能排版封面海报'],
  ['formatter', '中英文混排优化'],
] as const) {
  test(`Studio ${tab} reports failed storage and keeps the in-memory draft across tools`, async ({
    page,
  }) => {
    test.skip(!enabled('studio'));
    await page.addInitScript(() => {
      IDBObjectStore.prototype.put = () => {
        throw new DOMException('full', 'QuotaExceededError');
      };
    });
    await page.goto(`http://127.0.0.1:4404/?tab=${tab}`);
    await page.locator('textarea:visible').first().fill('无法落盘但不能丢失');
    await expect(page.getByRole('alert')).toContainText('暂存失败');
    await page.getByRole('button', { name: '共享素材资产画廊', exact: true }).click();
    await page.getByRole('button', { name: label, exact: true }).click();
    await expect(page.locator('textarea:visible').first()).toHaveValue('无法落盘但不能丢失');
    await expect(page.getByRole('alert')).toContainText('暂存失败');
  });
}
