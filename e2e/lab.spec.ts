import { readFile, writeFile } from 'node:fs/promises';
import { expect, test, type Page } from './test';
import { enabled } from './apps';
const root = 'http://127.0.0.1:4407/';
const writer = root + 'zen-writer/';
const waitSaved = (page: Page) => expect(page.locator('#saveStatus')).toHaveText('已保存于本机');
const press = (page: Page, id: string) => page.locator('#' + id).click();
async function download(page: Page, id: string) {
  const file = page.waitForEvent('download');
  await press(page, id);
  return readFile((await (await file).path())!, 'utf8');
}

test.describe('Lab', () => {
  test.skip(!enabled('lab'));
  test('shares one live volume across weather and at most three bowls and returns silent', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      const make = AudioContext.prototype.createGain;
      AudioContext.prototype.createGain = function () {
        const node = make.call(this);
        if (!Reflect.has(window, 'labMaster')) Reflect.set(window, 'labMaster', node);
        return node;
      };
    });
    await page.goto(root + 'audio-zen/');
    const master = () =>
      page.evaluate(() => {
        const m = Reflect.get(window, 'labMaster') as GainNode | undefined;
        return m ? [m.gain.value, m.context.state] : null;
      });
    expect(await master()).toBeNull();
    await press(page, 'rainBtn');
    await expect(page.locator('#rainBtn')).toHaveAttribute('aria-pressed', 'true');
    await press(page, 'windBtn');
    await page.locator('#strike').focus();
    await page.keyboard.press('Enter');
    await page.evaluate(() => {
      for (let n = 0; n < 19; n++) document.getElementById('strike')!.click();
    });
    await expect(page.locator('#stopSound')).toHaveAttribute('data-voices', '3');
    await page.locator('#volumeSlider').fill('25');
    expect(await master()).toEqual([0.25, 'running']);
    await page.locator('#preset').selectOption('write');
    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, value: true });
      document.dispatchEvent(new Event('visibilitychange'));
      Reflect.deleteProperty(document, 'hidden');
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await expect.poll(master).toEqual([expect.any(Number), 'closed']);
    await expect(page.locator('#stopSound')).toHaveAttribute('data-voices', '0');
    await expect(page.locator('#windBtn')).toHaveAttribute('aria-pressed', 'false');
    await press(page, 'rainBtn');
    await press(page, 'forward-sound');
    await expect(page).toHaveURL(writer);
    await expect(page.locator('#volumeSlider')).toHaveValue('25');
    await expect(page.locator('#preset')).toHaveValue('write');
    expect(await master()).toBeNull();
    await press(page, 'windBtn');
    await press(page, 'writer-tools');
    await press(page, 'stopSound');
    await expect(page.locator('#stopSound')).toBeHidden();
    await page.reload();
    expect(await master()).toBeNull();
  });
  test('reveals the second sentence at the natural end of a single bowl', async ({ page }) => {
    await page.goto(root + 'audio-zen/?piece=quiet');
    await press(page, 'strike');
    await expect(page.locator('#stopSound')).toHaveAttribute('data-voices', '1');
    await expect(page.locator('#answer')).toBeVisible({ timeout: 17500 });
    await expect(page.locator('#stopSound')).toHaveAttribute('data-voices', '0');
    await expect(page.locator('#strike')).toBeDisabled();
  });
  test('reads the quiet fragment once, supports skipping and survives unavailable audio', async ({
    page,
  }) => {
    const url = root + 'audio-zen/?piece=quiet';
    await page.goto(url);
    await expect(page.locator('#answer')).toBeHidden();
    await press(page, 'strike');
    await expect(page.locator('#strike')).toBeDisabled();
    await expect(page.locator('#answer')).toBeHidden();
    await press(page, 'stopSound');
    await expect(page.locator('#answer')).toBeVisible();
    await expect(page.getByText('读「深夜独白」', { exact: false })).toHaveAttribute(
      'href',
      /trail=night/,
    );
    await page.reload();
    await press(page, 'skip-echo');
    await expect(page.locator('#answer')).toBeVisible();
    await page.addInitScript(() =>
      Object.defineProperty(window, 'AudioContext', {
        value: class {
          constructor() {
            throw Error();
          }
        },
      }),
    );
    await page.reload();
    await press(page, 'strike');
    await expect(page.locator('#soundTip')).toContainText('声音未开启');
    await expect(page.locator('#answer')).toBeVisible();
    await page.getByText('写给自己 →').click();
    await expect(page.locator('#question')).toContainText('只想讲给自己听');
    await expect(page.locator('#editor')).toHaveValue('');
  });
  test('replays ink after rotation, undo and clear, and crops a transparent card', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(root + 'ink-flow/');
    await press(page, 'dry');
    const canvas = page.locator('#canvas');
    const mark = () =>
      canvas.evaluate(
        (c: HTMLCanvasElement) =>
          c.getContext('2d')!.getImageData(Math.floor(c.width / 2), Math.floor(c.height / 2), 1, 1)
            .data[3],
      );
    await press(page, 'drop');
    await expect.poll(mark).toBeGreaterThan(0);
    await page.setViewportSize({ width: 844, height: 390 });
    await expect.poll(mark).toBeGreaterThan(0);
    await press(page, 'undo');
    await expect.poll(mark).toBe(0);
    await press(page, 'redo');
    await expect.poll(mark).toBeGreaterThan(0);
    await canvas.focus();
    await page.keyboard.press('Space');
    await expect.poll(mark).toBe(0);
    await press(page, 'undo');
    await press(page, 'freeze');
    await page.locator('#format').selectOption('card');
    await page.locator('#transparent').check();
    await expect(page.locator('#dimensions')).toContainText('1600 × 1000 px · 透明底');
    const pixels = await page.locator('#proof-image').evaluate(async (i: HTMLImageElement) => {
      await i.decode();
      const c = document.createElement('canvas');
      c.width = i.naturalWidth;
      c.height = i.naturalHeight;
      const g = c.getContext('2d')!;
      g.drawImage(i, 0, 0);
      return [g.getImageData(0, 0, 1, 1).data[3], g.getImageData(800, 500, 1, 1).data[3]];
    });
    expect(pixels[0]).toBe(0);
    expect(pixels[1]).toBeGreaterThan(0);
    await page.locator('#small').check();
    await expect(page.locator('#dimensions')).toContainText('800 × 500 px · 透明底');
    await press(page, 'return-ink');
    await expect.poll(mark).toBeGreaterThan(0);
  });
  test('remembers only touched positions between snow refrains, including after reflow', async ({
    page,
  }) => {
    await page.goto(root);
    await expect(page.locator('.issues a')).toHaveCount(3);
    await page.locator('.issues a[href$="piece=snow"]').click();
    await expect(page.locator('#lab-name')).toHaveText('落雪有回声');
    await press(page, 'first-snow');
    await expect(page.locator('#page-count')).toContainText('第 3 / 6 节');
    await press(page, 'scatter');
    await expect(page.locator('#echo-note')).toHaveText('记下了 6 个字的位置');
    await page.setViewportSize({ width: 390, height: 844 });
    await press(page, 'last-snow');
    await expect(page.locator('#page-count')).toContainText('第 5 / 6 节');
    await expect(page.locator('#echo-note')).toContainText('上次拨过的 6 个字');
    await press(page, 'compare-snow');
    const columns = await page.locator('#comparison pre').allTextContents();
    expect(columns[0]).toEqual(columns[2]);
    await expect(page.locator('#comparison section:first-child mark')).toHaveCount(6);
    await expect(page.locator('#comparison section:nth-child(2) mark')).toHaveCount(0);
    await expect(page.locator('#comparison section:last-child mark')).toHaveCount(6);
    expect(columns[1]).toContain('当年雪泥鸿痕看不到');
    await page.keyboard.press('Escape');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await expect(page.locator('#scatter')).toBeDisabled();
    await press(page, 'first-snow');
    await press(page, 'last-snow');
    await expect(page.locator('#page-count')).toContainText('第 5 / 6 节');
  });
  test('only links published originals from Main and Graph and rejects missing pieces', async ({
    page,
  }) => {
    test.skip(!enabled('main') || !enabled('graph'));
    await page.goto('http://127.0.0.1:4401/fragments/');
    await expect(page.locator('a.lab-link')).toHaveCount(3);
    await expect(page.locator('[id="240620-quiet"] a.lab-link')).toHaveAttribute(
      'href',
      /audio-zen\/\?piece=quiet$/,
    );
    await page.goto('http://127.0.0.1:4401/writing/snowflake_song/');
    await expect(page.locator('a.lab-link')).toHaveAttribute(
      'href',
      /floating-verse\/\?piece=snow$/,
    );
    await page.goto('http://127.0.0.1:4402/?trail=night');
    await expect(
      page.locator('#related-sites a[href*="lab."], #related-sites a[href*="4325"]'),
    ).toHaveAttribute('href', /piece=quiet$/);
    await page.goto('http://127.0.0.1:4402/?focus=fragments%2F240610-train');
    await expect(page.locator('#related-sites a')).toHaveAttribute('href', /piece=train$/);
    for (const path of [
      'audio-zen/?piece=train',
      'ink-flow/?piece=rain&piece=rain',
      'floating-verse/?piece=expired',
    ]) {
      await page.goto(root + path);
      await expect(page.locator('#unknown')).toBeVisible();
      await expect(page.locator('canvas')).toBeHidden();
    }
  });
  test('keeps the sheet still while tools and edge controls recede and return', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(writer);
    const editor = page.locator('#editor');
    const header = page.locator('.writer-head');
    const footer = page.locator('.paper footer');
    await expect(editor).toBeEnabled();
    await expect(editor).toHaveAttribute('placeholder', /在此处开始静默写作/);
    await expect(page.locator('#fontSizeSlider')).toBeVisible();
    await expect(page.locator('#rainBtn')).toHaveAccessibleName('雨声');
    await expect(page.locator('#windBtn')).toHaveAccessibleName('微风');
    await page.evaluate(() => document.fonts.ready);
    await editor.click();
    await expect(header).toHaveCSS('opacity', '0');
    await expect(footer).toHaveCSS('opacity', '0');
    await expect(editor).toHaveValue('');
    await page.keyboard.press('Escape');
    for (const width of [1280, 390, 320]) {
      await page.setViewportSize({ width, height: 740 });
      // Wait for the visual viewport resize to reach the sheet before comparing geometry.
      await expect(page.locator('body')).toHaveCSS('height', '740px');
      const rect = await editor.boundingBox();
      await press(page, 'writer-tools');
      await expect(page.locator('#preset')).toBeVisible();
      await expect(page.locator('#preset')).not.toBeFocused();
      await page.keyboard.press('Escape');
      await page.locator('#writer-tools').press('Enter');
      await expect(page.locator('#preset')).toBeFocused();
      expect(await editor.boundingBox()).toEqual(rect);
      await page.keyboard.press('Escape');
      await expect(page.locator('#tools')).toBeHidden();
      await expect(page.locator('#writer-tools')).toBeFocused();
      await editor.fill('纸上的雨 ' + width);
      await expect(header).toHaveCSS('opacity', '0');
      await expect(header).toHaveCSS('pointer-events', 'none');
      await expect(footer).toHaveCSS('opacity', '0');
      await page.keyboard.press('Escape');
      await expect(header).toHaveCSS('opacity', '1');
      await expect(footer).toHaveCSS('opacity', '1');
      await expect(editor).toBeFocused();
      await waitSaved(page);
      expect(await editor.boundingBox()).toEqual(rect);
    }
    await editor.fill('停笔后仍可继续写');
    await expect(header).toHaveCSS('opacity', '0');
    await expect(header).toHaveCSS('opacity', '1');
    await expect(editor).toBeFocused();
    await editor.press('End');
    await page.keyboard.insertText('。');
    await expect(header).toHaveCSS('opacity', '0');
    await page.mouse.move(8, 200);
    await expect(header).toHaveCSS('opacity', '1');
  });
  test('recalls the writing controls on a second tap and keeps the sheet still with rain', async ({
    browser,
  }) => {
    const page = await browser.newPage({
      hasTouch: true,
      viewport: { width: 390, height: 844 },
      reducedMotion: 'reduce',
    });
    try {
      await page.goto(writer);
      const editor = page.locator('#editor');
      const header = page.locator('.writer-head');
      await expect(editor).toBeEnabled();
      await page.evaluate(() => document.fonts.ready);
      const rect = await editor.boundingBox();
      await editor.tap();
      await expect(header).toHaveCSS('opacity', '0');
      await editor.tap();
      await expect(header).toHaveCSS('opacity', '1');
      await page.locator('#writer-tools').tap();
      await expect(page.locator('#preset')).toBeVisible();
      await expect(page.locator('#preset')).not.toBeFocused();
      await page.locator('#writer-tools').tap();
      await page.locator('#rainBtn').tap();
      await expect(page.locator('#rainBtn')).toHaveAttribute('aria-pressed', 'true');
      expect(await editor.boundingBox()).toEqual(rect);
      await page.locator('#stopSound').tap();
      await expect(page.locator('#stopSound')).toBeHidden();
      expect(await editor.boundingBox()).toEqual(rect);
    } finally {
      await page.close();
    }
  });
  test('previews the current selection directly from the three writing shortcuts', async ({
    page,
  }) => {
    await page.goto(writer);
    const editor = page.locator('#editor');
    await editor.fill('第一行\n  风和雨  \n尾声');
    await page.keyboard.press('Escape');
    await editor.evaluate((e: HTMLTextAreaElement) => e.setSelectionRange(4, 11));
    for (const [label, target] of [
      ['卡片', 'card'],
      ['海报', 'poster'],
      ['沙盒', 'graph'],
    ]) {
      await page.getByRole('button', { name: label, exact: true }).click();
      await expect(page.locator('#choose')).toBeHidden();
      await expect(page.locator('#passage')).toHaveValue('  风和雨  ');
      await expect(page.locator('#where')).toHaveValue(target);
      await page.keyboard.press('Escape');
    }
    await press(page, 'take');
    expect(await download(page, 'downloadTextBtn')).toBe('  风和雨  ');
    await expect(editor).toHaveValue('第一行\n  风和雨  \n尾声');
  });
  test('reports failed autosave and keeps the actual download available', async ({ page }) => {
    await page.goto(writer);
    await page.evaluate(() => {
      IDBObjectStore.prototype.put = () => {
        throw new DOMException('full', 'QuotaExceededError');
      };
    });
    const text = '  必须保留的文字\n下一行  ';
    await page.locator('#editor').fill(text);
    await expect(page.getByRole('alert')).toContainText('保存失败');
    await expect(page.locator('.paper footer')).toHaveCSS('opacity', '1');
    expect(await download(page, 'rescue')).toBe(text);
  });
  test('keeps the page editable with storage disabled', async ({ page }) => {
    await page.addInitScript(() => {
      IDBFactory.prototype.open = () => {
        throw new DOMException('denied', 'SecurityError');
      };
    });
    await page.goto(writer);
    await expect(page.locator('#saveStatus')).toContainText('不可用');
    await page.locator('#editor').fill('本页');
    expect(await download(page, 'rescue')).toBe('本页');
  });
  test('migrates only an unchanged old draft and retries after interruption', async ({ page }) => {
    const text = '  旧稿\n第二段𠮷  ';
    await page.goto(root);
    await page.evaluate((value) => localStorage.setItem('newmaybe_zen_draft', value), text);
    await page.goto(writer);
    expect(await download(page, 'old-download')).toBe(text);
    await page.evaluate(() => {
      Storage.prototype.removeItem = () => {
        throw Error('中断');
      };
    });
    await press(page, 'migrate');
    await expect(page.locator('#warning')).toContainText('未清理');
    await page.reload();
    await expect(page.locator('#editor')).toHaveValue(text);
    await press(page, 'migrate');
    await expect(page.locator('#legacy')).toBeHidden();
    expect(await page.evaluate(() => localStorage.getItem('newmaybe_zen_draft'))).toBeNull();
    await page.reload();
    await expect(page.locator('#editor')).toHaveValue(text);
    await page.goto(root);
    await expect(page.locator('#continue')).toHaveText('继续写');
    await expect(page.locator('body')).not.toContainText('第二段');
  });
  test('checks the legacy source again before changing the current sheet', async ({ page }) => {
    await page.goto(root);
    await page.evaluate(() => localStorage.setItem('newmaybe_zen_draft', '原始旧稿'));
    await page.goto(writer);
    await expect(page.locator('#legacy')).toBeVisible();
    await page.evaluate(() => localStorage.setItem('newmaybe_zen_draft', '旧页又写了一句'));
    await press(page, 'migrate');
    await expect(page.locator('#warning')).toContainText('其他页面更改');
    await page.reload();
    await expect(page.locator('#legacy')).toBeVisible();
    await expect(page.locator('#editor')).toHaveValue('');
    expect(await download(page, 'old-download')).toBe('旧页又写了一句');
  });
  test('keeps both versions when two writers edit the same revision without a broadcast channel', async ({
    page,
    context,
  }) => {
    await context.addInitScript(() => {
      Object.defineProperty(window, 'BroadcastChannel', { value: undefined });
    });
    const other = await context.newPage();
    await Promise.all([page.goto(writer), other.goto(writer)]);
    await expect(other.locator('#editor')).toBeEnabled();
    await page.locator('#editor').fill('窗口一');
    await waitSaved(page);
    await other.locator('#editor').fill('窗口二');
    await expect(other.locator('#theirs')).toHaveText('窗口一');
    await expect(other.locator('#mine')).toHaveText('窗口二');
    expect(await download(other, 'download-theirs')).toBe('窗口一');
    expect(await download(other, 'download-mine')).toBe('窗口二');
    await page.locator('#editor').fill('再改一份');
    await expect(page.locator('#third')).toBeVisible();
    await expect(page.locator('#use-mine')).toBeHidden();
    expect(await download(page, 'download-mine')).toBe('再改一份');
    page.on('dialog', (d) => d.accept());
    await page.reload();
    await expect(page.locator('#mine')).toHaveText('窗口二');
    await press(page, 'use-mine');
    await waitSaved(page);
    await page.reload();
    await expect(page.locator('#editor')).toHaveValue('窗口二');
    await expect(page.locator('#conflict')).toBeHidden();
    await other.close();
  });
  test('isolates prompts, temporary incoming copies and local text and lets the writer undo insertion', async ({
    page,
  }) => {
    await page.goto(writer);
    const editor = page.locator('#editor');
    await editor.fill('稿纸');
    await waitSaved(page);
    const arrival =
      writer +
      '#' +
      new URLSearchParams({ prompt: '写一个问题', draft: '  临时 + & #\n稿  ', theme: 'paper' });
    await page.goto(root);
    await page.goto(arrival);
    await expect(page).toHaveURL(writer);
    await expect(editor).toHaveValue('稿纸');
    await expect(page.locator('#question')).toHaveText('写一个问题');
    await press(page, 'open-temp');
    await expect(editor).toHaveValue('  临时 + & #\n稿  ');
    await editor.fill('临时改写');
    await expect(page.locator('#tools')).toBeHidden();
    await expect(page.locator('.paper footer')).toHaveCSS('opacity', '1');
    await page.keyboard.press('Escape');
    await press(page, 'take');
    expect(await download(page, 'downloadTextBtn')).toBe('临时改写');
    page.once('dialog', (d) => d.accept());
    await press(page, 'mode');
    await expect(editor).toHaveValue('稿纸');
    await page.keyboard.press('Escape');
    await editor.evaluate((e: HTMLTextAreaElement) => e.setSelectionRange(1, 1));
    await press(page, 'insert-prompt');
    await expect(editor).toHaveValue('稿写一个问题纸');
    await press(page, 'undo-insert');
    await waitSaved(page);
    await page.reload();
    await expect(editor).toHaveValue('稿纸');
    await expect(page.locator('#question')).toHaveText('');
  });
  test('only sends selected text and leaves the editor untouched on cancel', async ({ page }) => {
    await page.goto(writer);
    const full = '第一行\n  风和雨  \n第三行';
    const editor = page.locator('#editor');
    await editor.fill(full);
    await waitSaved(page);
    await editor.evaluate((e: HTMLTextAreaElement) => e.setSelectionRange(4, 11));
    await press(page, 'take');
    await expect(page.locator('#selected')).toBeChecked();
    await press(page, 'sendToManuscript');
    await expect(page.locator('#passage')).toHaveValue('  风和雨  ');
    await page.keyboard.press('Escape');
    await expect(page.locator('#transfer')).toBeHidden();
    await expect(page.locator('#tools')).toBeHidden();
    await expect(editor).toHaveValue(full);
    await press(page, 'take');
    await page.locator('#selected').uncheck();
    expect(await download(page, 'downloadTextBtn')).toBe(full);
  });
  test('refuses query text, handles long links and does not save during composition', async ({
    page,
  }) => {
    await page.goto(writer + '?draft=private');
    await expect(page).toHaveURL(writer);
    await expect(page.locator('#warning')).toContainText('停用');
    const editor = page.locator('#editor');
    await expect(editor).toHaveValue('');
    await editor.dispatchEvent('compositionstart');
    await editor.fill('组合');
    await expect(page.locator('#saveStatus')).not.toHaveText('正在保存…');
    await editor.dispatchEvent('compositionend');
    await waitSaved(page);
    const text = '  诗'.repeat(2400);
    await editor.fill(text);
    await waitSaved(page);
    await press(page, 'take');
    await press(page, 'sendToAIBtn');
    await expect(page.locator('#send')).toBeDisabled();
    await expect(page.locator('#passage')).toHaveValue(text);
    expect(await download(page, 'export')).toBe(text);
  });
  test('stops at distinct windows, reads the exact source and hands an independent answer to Studio', async ({
    page,
    context,
  }, info) => {
    test.skip(!enabled('studio'));
    await context.route('http://localhost:4326/**', (route) => route.fulfill({ body: 'Studio' }));
    await page.goto(root);
    await expect(page.locator('#last-line')).toBeHidden();
    await page.screenshot({ path: info.outputPath('home.png'), fullPage: true });
    const plane = page.locator('.town-plane');
    const stop = async () => {
      const before = await plane.getAttribute('style');
      await press(page, 'ride');
      await expect(page.locator('#ride-state')).toHaveText('行驶中');
      await expect.poll(() => plane.getAttribute('style')).not.toBe(before);
      await press(page, 'window-button');
      await expect(page.locator('#ride-state')).toHaveText('停驻');
      await expect(page.locator('#last-line')).toBeVisible();
      return plane.getAttribute('style');
    };
    const first = await stop();
    expect(await stop()).not.toBe(first);
    await press(page, 'read');
    await expect(page.locator('#original')).toContainText('生活里大多数的遗憾');
    await press(page, 'quote-card');
    await expect(page.locator('#credit')).toContainText('newmaybe');
    const open = async () => {
      const popup = page.waitForEvent('popup');
      await press(page, 'send');
      const studio = await popup;
      const link = new URL(studio.url());
      expect(link.origin).toBe('http://localhost:4326');
      await studio.goto('http://127.0.0.1:4404/' + link.search + link.hash);
      await expect(studio).not.toHaveURL(/draft=/);
      return studio;
    };
    const original = await open();
    await expect(original.locator('#card-exc-content')).toHaveValue(
      (await page.locator('#original').textContent())!,
    );
    await expect(
      original.locator('a[href="https://newmaybe.com/fragments/#240610-train"]').first(),
    ).toBeVisible();
    await original.close();
    await page.locator('#original').evaluate((p) => {
      const text = p.firstChild!;
      getSelection()!.setBaseAndExtent(text, 0, text, 6);
    });
    await press(page, 'quote-card');
    await expect(page.locator('#scope')).toHaveText('原作选段');
    await expect(page.locator('#passage')).toHaveValue('人在高铁上，');
    await expect(page.locator('#credit')).toContainText('newmaybe');
    await press(page, 'dismiss');
    await press(page, 'reply');
    await expect(page.locator('#question')).toContainText('如果车窗能多停一秒');
    await expect(page.locator('#editor')).toHaveValue('');
    const answer = '  窗外的灯还亮着。\n我想看清那盏灯。  ';
    await page.locator('#editor').fill(answer);
    await waitSaved(page);
    await press(page, 'take');
    await press(page, 'sendToManuscript');
    const manuscript = await open();
    await expect(manuscript.locator('#manuscript')).toHaveValue(answer);
    await manuscript.close();
    await press(page, 'take');
    await press(page, 'sendToCardBtn');
    await expect(page.locator('#passage')).toHaveValue(answer);
    await expect(page.locator('#credit')).toHaveText('');
    const card = await open();
    await expect(card.locator('#card-frag-content')).toHaveValue(answer);
    const pending = card.waitForEvent('download');
    await card.getByRole('button', { name: '导出卡片图片 PNG' }).click();
    const png = await readFile((await (await pending).path())!);
    expect(png.readUInt32BE(16)).toBe(1600);
    expect(png.readUInt32BE(20)).toBe(1000);
    await writeFile(info.outputPath('reply.png'), png);
    await card.close();
  });
  test('supports static windows and keeps canvas controls reachable without idle frames', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto(root + 'floating-verse/?piece=train');
    await expect(page.locator('#ride')).toHaveText('换一扇窗');
    await press(page, 'ride');
    await expect(page.locator('#last-line')).toBeVisible();
    await page.goto(root + 'floating-verse/?piece=none');
    await expect(page.locator('#unknown')).toBeVisible();
    await page.addInitScript(() => {
      let count = 0;
      const schedule = window.requestAnimationFrame.bind(window);
      window.requestAnimationFrame = (f) =>
        schedule((t) => {
          count++;
          f(t);
        });
      Object.defineProperty(window, 'frameCount', { get: () => count });
    });
    for (const [path, ids] of [
      ['ink-flow', ['sizeSlider', 'spreadSlider', 'clearBtn']],
      ['audio-zen', ['stopSound', 'volumeSlider', 'rainBtn']],
      ['floating-verse', ['read-verse', 'next']],
      ['zen-writer', ['fontSizeSlider', 'rainBtn', 'windBtn', 'writer-tools', 'take']],
    ] as const) {
      await page.goto(root + path + '/');
      for (const [width, height] of [
        [320, 640],
        [390, 844],
        [768, 1024],
        [844, 390],
        [1280, 844],
      ]) {
        await page.setViewportSize({ width, height });
        await page.evaluate(() => document.fonts.ready);
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
        for (const id of ids) {
          const control = page.locator('#' + id);
          await expect(control).toBeVisible();
          await expect
            .poll(
              () =>
                control.evaluate((el) => {
                  const r = el.getBoundingClientRect();
                  return (
                    r.left >= 0 &&
                    r.right <= innerWidth &&
                    el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))
                  );
                }),
              { message: `${path} @ ${width}x${height}: #${id} must be reachable` },
            )
            .toBe(true);
        }
      }
      if (path === 'zen-writer') continue;
      await page.waitForTimeout(200);
      const count = () => page.evaluate(() => Reflect.get(window, 'frameCount'));
      const start = await count();
      await page.waitForTimeout(180);
      expect(await count()).toBe(start);
      if (path === 'ink-flow') {
        await press(page, 'drop');
        const ink = () =>
          page
            .locator('canvas')
            .evaluate(
              (el: HTMLCanvasElement) =>
                el
                  .getContext('2d')!
                  .getImageData(Math.floor(el.width / 2), Math.floor(el.height / 2), 1, 1).data[3],
            );
        expect(await ink()).toBeGreaterThan(0);
        await press(page, 'clearBtn');
        expect(await ink()).toBe(0);
      }
    }
  });
  test('keeps the original text available without the main site, scripting or canvas', async ({
    browser,
    page,
  }) => {
    const plain = await browser.newPage({ javaScriptEnabled: false });
    try {
      await plain.route('https://newmaybe.com/**', (r) => r.abort());
      await plain.goto(root + 'floating-verse/?piece=train');
      const original = plain.locator('#train noscript p');
      await expect(original).toBeVisible();
      await expect(original).toHaveText(/人在高铁上，速度快得.*我想，生活里/);
      const poems = plain.locator('main > noscript pre');
      await expect(poems.first()).toBeVisible();
      await expect(poems.first()).toContainText('撑着油纸伞');
      await expect(poems.last()).toBeVisible();
      await expect(poems.last()).toContainText('孤冷倚旧梦念断桥');
    } finally {
      await plain.close();
    }
    await page.addInitScript(() =>
      Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', { value: () => null }),
    );
    await page.goto(root + 'floating-verse/?piece=snow');
    await expect(page.locator('#snow-text')).toBeVisible();
    await expect(page.locator('#alley-text')).toBeHidden();
  });
  test('reads both published poems and keeps trial text out of the source export', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 844, height: 390 });
    await page.goto(root + 'floating-verse/');
    await expect(page.locator('#page-count')).toContainText('1 / 2 页');
    await press(page, 'next');
    await expect(page.locator('#page-count')).toContainText('2 / 2 页');
    await press(page, 'read-verse');
    expect((await page.locator('#alley-text').innerText()).split('\n')).toHaveLength(9);
    await press(page, 'snow');
    await press(page, 'read-verse');
    await expect(page.locator('#snow-text')).toContainText('孤冷倚旧梦念断桥');
    await press(page, 'verse-card');
    await expect(page.locator('#passage')).toHaveValue(/雪花飘啊飘/);
    await press(page, 'dismiss');
    await press(page, 'enter');
    const trial = '𠮷，雨\n\n' + '长'.repeat(100);
    await page.locator('#poem-input').fill(trial);
    await press(page, 'preview-verse');
    await expect(page.locator('#verse-card')).toBeHidden();
    await press(page, 'read-verse');
    await expect(page.locator('#private-text')).toHaveText(trial);
    await page.reload();
    await expect(page.locator('#private-text')).toHaveText('');
  });
});
