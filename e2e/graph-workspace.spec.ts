import { readFile } from 'node:fs/promises';
import { enabled } from './apps';
import { expect, test, type Page } from './test';
const base = 'http://127.0.0.1:4402/';
async function collect(page: Page) {
  await page.locator('#more').click();
  await page.locator('#collect-work').click();
  await expect(page.locator('#annotation')).toBeVisible();
}
async function save(page: Page) {
  await page.locator('#save-local').click();
  await expect(page.locator('#save-state')).toContainText('已保存到本机');
}
async function backup(page: Page) {
  const file = page.waitForEvent('download');
  await page.locator('#backup-garden').click();
  return readFile((await (await file).path())!, 'utf8');
}
test.describe('Graph workspace', () => {
  test.skip(!enabled('graph'));
  test('uses recorded cutoffs across views, hides future links and restores a trail departure', async ({
    page,
  }, info) => {
    await page.goto(base + '?focus=fragments/240601-rain&year=2012');
    const years = page.locator('#through-year');
    await expect(page.locator('#read-title')).toHaveText('窗外的雨');
    await expect(years).toHaveValue('');
    await years.selectOption('2016');
    await expect(page.locator('#future-work')).toContainText('2026 年出现');
    await expect(page.locator('#reader')).toBeHidden();
    await expect(page.locator('#graph .active-selected')).toHaveCount(0);
    await page.locator('#find-future').click();
    await expect(page.locator('#read-title')).toHaveText('窗外的雨');
    await years.selectOption('2016');
    await page.locator('#later').click();
    await expect(years).toHaveValue('2022');
    await page.locator('#earlier').click();
    await expect(years).toHaveValue('2016');
    await expect(page.locator('#year-gaps')).toContainText('2017–2021');
    const data = await (await page.request.get(base + 'graph-data.json')).json();
    for (const year of ['2012', '2013', '2016', '2022', '2025', '2026']) {
      await years.selectOption(year);
      const ids = new Set(
        data.nodes
          .filter((w: { date: string }) => w.date.slice(0, 4) <= year)
          .map((w: { id: string }) => w.id),
      );
      const links = data.links.filter(
        (l: { source: string; target: string }) => ids.has(l.source) && ids.has(l.target),
      );
      const pairs = new Set(
        links.map((l: { source: string; target: string }) => [l.source, l.target].sort().join('|')),
      );
      const alone =
        ids.size -
        new Set(links.flatMap((l: { source: string; target: string }) => [l.source, l.target]))
          .size;
      await expect(page.locator('#graph circle')).toHaveCount(ids.size);
      await expect(page.locator('#graph .link')).toHaveCount(pairs.size);
      await expect(page.locator('#period-count')).toHaveText(
        ids.size + ' 篇 · ' + pairs.size + ' 对关系 · ' + alone + ' 篇独立',
      );
      if (year === '2016')
        await page.screenshot({ path: info.outputPath('period.png'), fullPage: true });
    }
    await years.selectOption('2012');
    await page.locator('#btn-catalog').click();
    await expect(years).toHaveValue('2012');
    await expect(page.locator('#graph .link')).toHaveCount(0);
    const rows = page.locator('#catalog-list button');
    await rows.first().click();
    await page.locator('#choose-pair').click();
    await rows.nth(1).click();
    await page.locator('#choose-pair').click();
    await expect(page.locator('#parallel')).toContainText('自选两篇');
    await page.keyboard.press('Escape');
    await page.locator('#btn-trail').click();
    await expect(page.locator('#period')).toBeHidden();
    await page.locator('#resume-period').click();
    await expect(page.locator('#catalog')).toBeVisible();
    await expect(years).toHaveValue('2012');
    await page.reload();
    await expect(years).toHaveValue('2012');
    await page.locator('#open-search').click();
    await page.locator('#graph-search').fill('窗外的雨');
    await expect(page.locator('#search-results button')).toHaveCount(0);
  });
  test('collects once, saves only references, survives withdrawal, restores and clears', async ({
    page,
  }, info) => {
    page.on('dialog', (d) => d.accept());
    await page.goto(base);
    await collect(page);
    await expect(page.locator('#graph circle')).toHaveCount(1);
    await expect(page.locator('#sandbox-quote')).toContainText('没写字的白纸');
    await page.locator('#annotation').fill('本机批注，不进入分享。');
    await page.locator('#btn-trail').click();
    await collect(page);
    await expect(page.locator('#graph circle')).toHaveCount(1);
    await expect(page.locator('#annotation')).toHaveValue('本机批注，不进入分享。');
    await save(page);
    const archive = await backup(page);
    expect(archive).toContain('本机批注');
    expect(archive).not.toContain('没写字的白纸');
    expect(archive).not.toContain('窗外的雨');
    const old = JSON.parse(archive);
    expect(old.nodes[0].sourceId).toBe('fragments/240601-rain');
    await page.reload();
    await expect(page.locator('#sandbox-controls')).toBeVisible();
    await expect(page.locator('#save-state')).toContainText('已从本机恢复');
    await page.locator('#graph circle').first().press('Enter');
    await expect(page.locator('#annotation')).toHaveValue('本机批注，不进入分享。');
    await page.locator('#annotation').fill('更新的批注');
    await expect(page.locator('#save-state')).toContainText('已保存到本机');
    await page.screenshot({ path: info.outputPath('saved.png'), fullPage: true });
    await page.route('**/graph-data.json', (r) =>
      r.fulfill({ json: { nodes: [], links: [], relations: [], trails: [] } }),
    );
    await page.reload();
    await page.locator('#btn-mode-sandbox').click();
    await page.locator('#graph circle').first().press('Enter');
    await expect(page.locator('#sandbox-pick')).toHaveText('原文不可用');
    await expect(page.locator('#annotation')).toHaveValue('更新的批注');
    await expect(page.locator('#sandbox-actions a')).toHaveCount(0);
    const restore = async (content: string) =>
      page.locator('#backup-file').setInputFiles({
        name: 'workspace.json',
        mimeType: 'application/json',
        buffer: Buffer.from(content),
      });
    await restore('{}');
    await expect(page.locator('#notice')).toContainText('备份损坏');
    await expect(page.locator('#annotation')).toHaveValue('更新的批注');
    await restore(archive);
    await expect(page.locator('#notice')).toContainText('已恢复完整备份');
    await page.locator('#graph circle').first().press('Enter');
    await expect(page.locator('#annotation')).toHaveValue('本机批注，不进入分享。');
    await page.locator('#clear-local').click();
    await expect(page.locator('#save-state')).toContainText('已清除');
    await expect(page.locator('#graph circle')).toHaveCount(0);
    await page.reload();
    await page.locator('#btn-mode-sandbox').click();
    await expect(page.locator('#save-local')).toBeVisible();
    await expect(page.locator('#graph circle')).toHaveCount(0);
  });
  test('keeps private edits on write failure and allows retry and backup', async ({ page }) => {
    await page.goto(base);
    await collect(page);
    await page.locator('#annotation').fill('不应丢失');
    await page.evaluate(() => {
      const put = IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put = function () {
        IDBObjectStore.prototype.put = put;
        throw new DOMException('quota', 'QuotaExceededError');
      };
    });
    await page.locator('#save-local').click();
    await expect(page.locator('#save-state')).toContainText('保存失败');
    expect(await backup(page)).toContain('不应丢失');
    await save(page);
  });
  test('only appends confirmed drafts to an existing local garden and never shares notes', async ({
    page,
  }) => {
    await page.goto(base);
    await collect(page);
    await page.locator('#annotation').fill('只在本机的批注');
    await save(page);
    await page.goto(base + '?view=map#draft=' + encodeURIComponent('取消的想法'));
    await expect(page.locator('#draft-text')).toHaveValue('取消的想法');
    await page.locator('#cancel').click();
    await page.locator('#btn-mode-sandbox').click();
    await expect(page.locator('#graph circle')).toHaveCount(1);
    const draft = '第一段。\n保留另一段。';
    await page.goto(base + '?view=catalog#draft=' + encodeURIComponent(draft));
    await expect(page.locator('#draft-text')).toHaveValue(draft);
    await expect(page).toHaveURL(base + '?view=catalog');
    await page.locator('#accept').click();
    await expect(page.locator('#save-state')).toContainText('已保存到本机');
    const garden = JSON.parse(await backup(page));
    expect(garden.nodes).toMatchObject([{ annotation: '只在本机的批注' }, { title: draft }]);
    await page.locator('#btn-trail').click();
    await page.locator('#more').click();
    await page.locator('#btn-send-to-card').click();
    await expect(page.locator('#draft-text')).toHaveValue(/没写字的白纸/);
    await expect(page.locator('#draft-text')).not.toHaveValue(/批注|保留另一段/);
    const entry = await page.evaluate(() => JSON.stringify([location.href, history.state]));
    expect(entry).not.toMatch(/批注|保留另一段|draft/);
  });
  test('rejects stale writes in a second tab even with notifications disabled', async ({
    page,
    context,
  }) => {
    await page.goto(base);
    await collect(page);
    await save(page);
    const other = await context.newPage();
    await other.addInitScript(() =>
      Object.defineProperty(window, 'BroadcastChannel', { value: undefined }),
    );
    await other.goto(base);
    await other.locator('#btn-mode-sandbox').click();
    await other.locator('#graph circle').first().press('Enter');
    await page.locator('#annotation').fill('较新版');
    await expect(page.locator('#save-state')).toContainText('已保存到本机');
    await other.locator('#annotation').fill('冲突的修改');
    await expect(other.locator('#save-state')).toContainText('暂停保存');
    expect(await backup(other)).toContain('冲突的修改');
    other.on('dialog', (d) => d.accept());
    await other.locator('#load-local').click();
    await expect(other.locator('#save-state')).toContainText('已从本机恢复');
    await other.locator('#graph circle').first().press('Enter');
    await expect(other.locator('#annotation')).toHaveValue('较新版');
    page.once('dialog', (d) => d.accept());
    await page.locator('#clear-local').click();
    await expect(page.locator('#save-state')).toContainText('已清除');
    await other.locator('#annotation').fill('旧页面不能复活被清除的花园');
    await expect(other.locator('#save-state')).toContainText('暂停保存');
    await other.locator('#load-local').click();
    await expect(other.locator('#save-state')).toContainText('仅在本页暂存');
    await expect(other.locator('#graph circle')).toHaveCount(0);
    await other.close();
  });
  test('starts from a route or blank, makes saving optional and stays usable on phones', async ({
    page,
  }, info) => {
    page.on('dialog', (d) => d.accept());
    await page.setViewportSize({ width: 320, height: 740 });
    await page.goto(base + '?view=map&year=2012');
    await expect(page.locator('#through-year')).toHaveValue('2012');
    await page.screenshot({ path: info.outputPath('small-period.png'), fullPage: true });
    await page.locator('#btn-mode-sandbox').click();
    await page.locator('#sandbox-trail').selectOption('leaving');
    await page.locator('#load-trail').click();
    await expect(page.locator('#graph circle')).toHaveCount(5);
    await expect(page.locator('#sandbox-pick')).toHaveText('青春散场');
    await page.locator('#btn-clear-all').click();
    await expect(page.locator('#graph circle')).toHaveCount(0);
    await page.locator('#node-title-input').fill('第一行。\n这是私人长文的第二行。');
    await page.locator('#btn-add-node').click();
    await page.locator('#annotation').fill('不保存');
    await expect(page.locator('#graph text')).toHaveText('第一行');
    await expect(page.locator('#sandbox-pick')).toContainText('第二行');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
    await page.screenshot({ path: info.outputPath('small-workspace.png'), fullPage: true });
    await page.reload();
    await page.locator('#btn-mode-sandbox').click();
    await expect(page.locator('#save-local')).toBeVisible();
    await expect(page.locator('#graph')).not.toContainText('第一行');
  });
});
