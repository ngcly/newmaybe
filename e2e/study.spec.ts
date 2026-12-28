import { expect, test } from './test';
import { enabled } from './apps';

test('Study warns when a draft cannot be saved and retains text for recovery', async ({ page }) => {
  test.skip(!enabled('study'));
  await page.goto('http://127.0.0.1:4405/#/practice');
  await page.getByRole('button', { name: '开始仿写练笔 ↓' }).first().click();
  await page.evaluate(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException('full', 'QuotaExceededError');
    };
  });
  await page.locator('textarea').first().fill('必须保留的习作');
  await expect(page.getByRole('alert')).toContainText('保存失败');
  await expect(page.locator('textarea').first()).toHaveValue('必须保留的习作');
  await page.evaluate(() => {
    location.hash = '#/books';
  });
  await expect(page).toHaveURL(/\/books$/);
  await expect(page.locator('textarea')).toHaveCount(0);
  await page.evaluate(() => {
    location.hash = '#/practice';
  });
  await page.getByRole('button', { name: '开始仿写练笔 ↓' }).first().click();
  await expect(page.locator('textarea').first()).toHaveValue('必须保留的习作');
  await expect(page.getByRole('alert')).toContainText('保存失败');
});

test('Study font controls change the rendered verse size', async ({ page }) => {
  test.skip(!enabled('study'));
  await page.goto('http://127.0.0.1:4405/#/book/shenglvqimeng/read/0');
  const verse = page.locator('.couplet-card p').first();
  await expect(verse).toBeVisible();
  const before = await verse.evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
  await page.getByRole('button', { name: '放大字号', exact: true }).first().click();
  await expect
    .poll(() => verse.evaluate((el) => parseFloat(getComputedStyle(el).fontSize)))
    .toBe(before + 1);
});
