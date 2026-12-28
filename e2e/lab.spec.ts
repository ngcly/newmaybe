import { expect, test } from './test';
import { enabled } from './apps';

test('Lab reports failed autosave and keeps export available', async ({ page }) => {
  test.skip(!enabled('lab'));
  await page.goto('http://127.0.0.1:4407/zen-writer/');
  await page.evaluate(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException('full', 'QuotaExceededError');
    };
  });
  await page.locator('#editor').fill('必须保留的文字');
  await expect(page.getByRole('alert')).toContainText('保存失败');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: '下载文字' }).click();
  expect(await (await download).failure()).toBeNull();
});
