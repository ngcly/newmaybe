import { test, expect, type Page } from './test';
import { enabled } from './apps';
import AxeBuilder from '@axe-core/playwright';

test('club opens the standalone featured section and keeps the archive reachable', async ({
  page,
}) => {
  test.skip(!enabled('club'));
  await page.setViewportSize({ width: 320, height: 844 });
  await page.goto('http://127.0.0.1:4406/');
  await page
    .getByRole('navigation', { name: '雅集导航' })
    .getByRole('link', { name: '一期一文' })
    .click();
  await expect(page).toHaveURL('http://127.0.0.1:4406/featured');
  await expect(page.getByRole('heading', { name: '一期一文', exact: true })).toBeVisible();
  await expect(page.locator('#root')).toHaveCount(0);
  await page.getByRole('link', { name: '浏览往期' }).click();
  await expect(page).toHaveURL('http://127.0.0.1:4406/featured/archive');
  await page.reload();
  await expect(page.getByRole('heading', { name: '往期精选', exact: true })).toBeVisible();
  await page.getByRole('navigation').getByRole('link', { name: '文友雅集' }).click();
  await expect(page).toHaveURL('http://127.0.0.1:4406/');
});

for (const theme of ['light', 'dark'] as const) {
  test(`club featured ${theme} supports narrow screens and accessible reading`, async ({
    page,
  }) => {
    test.skip(!enabled('club'));
    await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 320, height: 844 });
    await page.goto('http://127.0.0.1:4406/featured');
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).toBe(true);
    const audit = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
      .analyze();
    expect(
      audit.violations.filter((violation) =>
        ['serious', 'critical'].includes(violation.impact || ''),
      ),
    ).toEqual([]);
    const response = await page.goto('http://127.0.0.1:4406/featured/unknown-issue');
    expect(response?.status()).toBe(404);
  });
}

async function checkSound(page: Page, label: string, screenshot: string) {
  const sound = page.getByRole('button', { name: '开启' + label });
  const volume = page.getByRole('slider', { name: '音量' });
  await expect(page.getByRole('button')).toHaveCount(1);
  await expect(page.getByRole('switch')).toHaveCount(0);
  await expect(sound).toHaveText('');
  await expect(sound).toHaveAttribute('aria-pressed', 'false');
  await expect(volume).toBeHidden();
  const before = await sound.boundingBox();
  await sound.click();
  const stop = page.getByRole('button', { name: '关闭' + label });
  await expect(stop).toHaveAttribute('aria-pressed', 'true');
  await expect(volume).toBeVisible();
  expect(await stop.boundingBox()).toEqual(before);
  await page.keyboard.press('Tab');
  await expect(volume).toBeFocused();
  await volume.fill('20');
  await volume.press('ArrowRight');
  await expect(volume).toHaveValue('21');
  await page.screenshot({ path: screenshot });
  await stop.click();
  await expect(volume).toBeHidden();
  await expect(sound).toHaveAttribute('aria-pressed', 'false');
}

for (const width of [320, 1280]) {
  test(`first edition preserves the poem and offers opt-in sound at ${width}px`, async ({
    page,
  }, testInfo) => {
    test.skip(!enabled('club'));
    const failures: string[] = [];
    page.on('pageerror', (error) => failures.push(error.message));
    page.on('response', (response) => {
      if (response.status() >= 400) failures.push(`${response.status()}: ${response.url()}`);
    });
    await page.setViewportSize({ width, height: 900 });
    await page.goto('http://127.0.0.1:4406/featured/archive');
    await page.getByRole('link', { name: '记忆里的雨巷', exact: true }).click();
    await expect(page).toHaveURL('http://127.0.0.1:4406/featured/issue-001');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('记忆里的雨巷');
    await expect(page.getByRole('article')).toContainText('再无红袖添新香。');
    await expect(page.getByRole('link', { name: '主站原文', exact: true })).toHaveAttribute(
      'href',
      'https://newmaybe.com/writing/rainy_alley_remembered/',
    );
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    await checkSound(page, '雨声与配乐', testInfo.outputPath('rain-sound.png'));
    await page.screenshot({
      path: testInfo.outputPath('rain-alley.png'),
      fullPage: true,
      animations: 'disabled',
    });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await expect(page.locator('html')).toHaveClass(/motion-paused/);
    const audit = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
      .analyze();
    expect(
      audit.violations.filter((item) => ['serious', 'critical'].includes(item.impact || '')),
    ).toEqual([]);
    expect(failures).toEqual([]);
  });
}

test('the first edition follows the crossing, water and inscription in both directions', async ({
  page,
}) => {
  test.skip(!enabled('club'));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('http://127.0.0.1:4406/featured/issue-001');
  const stage = page.locator('.stage');
  await expect(stage).toHaveAttribute('data-view', 'lane');
  await page.getByRole('link', { name: '循着雨声，往里走' }).click();
  await expect(page.locator('.outside .wet')).toHaveCount(3);
  const scrollTo = async (fraction: number) => {
    await page.locator('.journey').evaluate((el, t) => {
      const height = el.getBoundingClientRect().height;
      window.scrollTo({ top: (height - innerHeight) * t, behavior: 'instant' });
    }, fraction);
  };
  await scrollTo(0.31);
  await expect(stage).toHaveAttribute('data-view', 'crossing');
  await expect(page.locator('.outside .wet').first()).toHaveText('青石路，灰砖墙，');
  await scrollTo(0.47);
  await expect(stage).toHaveAttribute('data-view', 'water');
  await scrollTo(0.76);
  await expect(stage).toHaveAttribute('data-view', 'desk');
  await expect(page.locator('.inside .wet')).toHaveCount(5);
  await scrollTo(0.96);
  await expect(page.locator('.inside .wet')).toHaveCount(8);
  const inscription = page.locator('.last .wet');
  await expect(inscription).toHaveText('再无红袖添新香。');
  const characters = inscription.locator('svg text');
  await expect(characters).toHaveCount(7);
  const [first, last] = await characters.evaluateAll((letters) => [
    letters[0].getBoundingClientRect().top,
    letters[6].getBoundingClientRect().top,
  ]);
  expect(last - first).toBeGreaterThan(90);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(page.locator('html')).toHaveClass(/motion-paused/);
  await expect(characters.first()).toHaveCSS('mask-image', 'none');
  await scrollTo(0.47);
  await expect(stage).toHaveAttribute('data-view', 'crossing');
  await expect(page.locator('.outside .wet')).toHaveCount(3);
  await scrollTo(0.76);
  await expect(stage).toHaveAttribute('data-view', 'desk');
  await expect(page.locator('.inside .wet')).toHaveCount(5);
  await page.goto('http://127.0.0.1:4406/featured/issue-001#stanza-lamp');
  await expect(stage).toHaveAttribute('data-view', 'crossing');
  await expect(page.locator('.book')).toHaveCSS('opacity', '0');
  await expect(page.locator('.inside .wet')).toHaveCount(0);
  await scrollTo(0);
  await expect(stage).toHaveAttribute('data-state', 'title');
});

test('the rain alley completes the encounter even if the distant sheet fails', async ({ page }) => {
  test.skip(!enabled('club'));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route('**/issue-001/assets/mist.webp', (route) => route.abort());
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('http://127.0.0.1:4406/featured/issue-001');
  const scroll = (progress: number) =>
    page.locator('.journey').evaluate((journey: HTMLElement, p) => {
      window.scrollTo({ top: (journey.offsetHeight - innerHeight) * p, behavior: 'instant' });
    }, progress);
  // The scenery and poem are outside the transparent effects canvas.
  // Stay below the reader's umbrella and ignore translucent rain and ripples.
  const opaquePixels = () =>
    page.locator('canvas').evaluate((canvas: HTMLCanvasElement) => {
      const { width, height } = canvas;
      const pixels = canvas
        .getContext('2d')!
        .getImageData(0, height * 0.22, width / 2, height * 0.7);
      let count = 0;
      for (let i = 3; i < pixels.data.length; i += 4) if (pixels.data[i] > 240) count++;
      return count;
    });
  await scroll(0.308);
  await expect(page.locator('.outside .wet').first()).toHaveText('青石路，灰砖墙，');
  await expect.poll(opaquePixels).toBeGreaterThan(10000);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await scroll(0.3839);
  await expect(page.locator('.outside .wet')).toHaveCount(1);
  await expect.poll(opaquePixels).toBeLessThan(100);
  await expect(page.locator('.stage')).toHaveAttribute('data-view', 'crossing');
  await scroll(0.34);
  await expect.poll(opaquePixels).toBeGreaterThan(10000);
});

test('the complete first edition remains readable without JavaScript', async ({ browser }) => {
  test.skip(!enabled('club'));
  const context = await browser.newContext({ javaScriptEnabled: false });
  try {
    const page = await context.newPage();
    await page.goto('http://127.0.0.1:4406/featured/issue-001');
    await expect(page.getByRole('article')).toContainText('我还撑着油纸伞，');
    await expect(page.getByRole('article')).toContainText('再无红袖添新香。');
    await expect(page.getByRole('button', { name: '开启雨声与配乐' })).toBeHidden();
  } finally {
    await context.close();
  }
});

for (const width of [320, 1280]) {
  test(`second edition walks the road with the poem and opt-in sound at ${width}px`, async ({
    page,
  }, testInfo) => {
    test.skip(!enabled('club'));
    const failures: string[] = [];
    page.on('pageerror', (error) => failures.push(error.message));
    page.on('response', (response) => {
      if (response.status() >= 400) failures.push(`${response.status()}: ${response.url()}`);
    });
    await page.setViewportSize({ width, height: 900 });
    await page.goto('http://127.0.0.1:4406/featured');
    await page.getByRole('link', { name: '那年，那人，那条路', exact: true }).click();
    await expect(page).toHaveURL('http://127.0.0.1:4406/featured/issue-002');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('那年，那人，那条路');
    await expect(page.getByRole('article')).toContainText('像未说出口的半句话。');
    await expect(page.getByRole('article')).toContainText('风却不是你。');
    await expect(page.getByRole('link', { name: '主站原文', exact: true })).toHaveAttribute(
      'href',
      'https://newmaybe.com/writing/that_year_that_person_that_road/',
    );
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    const stage = page.locator('.stage');
    const suffix = width < 900 ? '-m.webp' : '.webp';
    for (const [i, shot] of ['early', 'late', 'dusk'].entries()) {
      await expect(stage.locator('picture img').nth(i)).toHaveJSProperty(
        'currentSrc',
        new URL('issue-002/assets/' + shot + suffix, page.url()).href,
      );
    }
    await expect(stage).toHaveAttribute('data-state', 'title');
    await expect(stage).toHaveAttribute('data-action', 'facing');
    await expect(stage.locator('.late')).toHaveCSS('opacity', '0');
    await expect(stage.locator('.dusk')).toHaveCSS('opacity', '0');
    await checkSound(page, '风声与琴音', testInfo.outputPath('wind-sound.png'));
    await page.getByRole('link', { name: '往下读，就是往前走' }).click();
    await expect(stage).toHaveAttribute('data-state', 'year');
    await expect(stage).toHaveAttribute('data-action', 'wave');
    const verse = page.locator('#stanza-year');
    const lines = verse.locator('.line');
    await expect(lines).toHaveCount(4);
    await expect(lines.last()).toHaveAttribute('data-phase', 'reading');
    await expect(lines.last().locator('span').last()).toHaveCSS('opacity', '1');
    // A small scroll moves the text by the same distance, without changing the shot.
    const target = await verse.evaluate((e) => parseFloat(getComputedStyle(e).scrollMarginTop));
    await expect
      .poll(async () =>
        Math.abs((await verse.evaluate((e) => e.getBoundingClientRect().top)) - target),
      )
      .toBeLessThan(1);
    const top = await verse.evaluate((e) => e.getBoundingClientRect().top);
    await page.evaluate(() => window.scrollBy({ top: 40, behavior: 'instant' }));
    await expect
      .poll(() => verse.evaluate((e) => e.getBoundingClientRect().top))
      .toBeCloseTo(top - 40, 0);
    await expect(stage).toHaveAttribute('data-state', 'year');
    await page.locator('#stanza-road').evaluate((e) => e.scrollIntoView({ behavior: 'instant' }));
    await expect(stage).toHaveAttribute('data-state', 'road');
    await expect(stage.locator('.late')).toHaveCSS('opacity', '1');
    await page.goto('http://127.0.0.1:4406/featured/issue-002#stanza-person');
    await expect(stage).toHaveAttribute('data-state', 'person');
    await page.reload();
    await expect(stage).toHaveAttribute('data-state', 'person');
    await expect(stage).toHaveAttribute('data-action', /walk|bend/);
    const replay = page.getByRole('button', { name: '重看挥手' });
    await expect(replay).toBeHidden();
    await page.locator('#coda').evaluate((e) => e.scrollIntoView({ behavior: 'instant' }));
    await expect(stage).toHaveAttribute('data-action', 'gone');
    await expect(replay).toBeVisible();
    await expect(replay).toHaveText('');
    await replay.click();
    await expect(stage).toHaveAttribute('data-state', 'year');
    await expect(stage).toHaveAttribute('data-action', 'wave');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    await page.locator('#stanza-now').evaluate((e) => e.scrollIntoView({ behavior: 'instant' }));
    await expect(stage).toHaveAttribute('data-state', 'now');
    await expect(stage.locator('.late')).toHaveCSS('opacity', '1');
    await page.evaluate(() => (window.location.hash = 'coda'));
    await expect(stage).toHaveAttribute('data-state', 'wind');
    await expect(stage.locator('.dusk')).toHaveCSS('opacity', '1');
    const closing = page.locator('#coda .line');
    await expect(closing).toHaveAttribute('data-phase', 'reading');
    await expect(stage).toHaveAttribute('data-ending', 'wind');
    await expect(closing.locator('span').last()).toHaveCSS('transform', 'none');
    await closing.hover();
    await expect
      .poll(() => closing.evaluate((line) => line.getAnimations({ subtree: true }).length))
      .toBeGreaterThan(0);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await expect(page.locator('html')).toHaveClass(/motion-paused/);
    await expect(stage).toHaveAttribute('data-action', 'gone');
    await expect(replay).toBeHidden();
    await expect(page.locator('.coda-line')).toHaveCSS('opacity', '1');
    await expect(closing.locator('span').first()).toHaveCSS('translate', 'none');
    await expect(lines.first().locator('span').first()).toHaveCSS('transform', 'none');
    await page.screenshot({ path: testInfo.outputPath('that-road.png') });
    await page.locator('footer').scrollIntoViewIfNeeded();
    await expect(page.locator('footer')).toBeInViewport();
    await expect(page.getByRole('link', { name: /再读一遍/ })).toHaveCount(0);
    await expect(page.locator('footer')).toContainText('愿你也有一条，可以重走的路。');
    await expect(page.locator('footer a')).toHaveCount(4);
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
    await expect(stage).toHaveAttribute('data-state', 'title');
    await expect(stage.locator('.late')).toHaveCSS('opacity', '0');
    await expect(stage).toHaveAttribute('data-action', 'facing');
    const audit = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
      .analyze();
    expect(
      audit.violations.filter((item) => ['serious', 'critical'].includes(item.impact || '')),
    ).toEqual([]);
    expect(failures).toEqual([]);
  });
}

test('the farewell follows the verse in both directions and waits for the reader', async ({
  page,
}) => {
  test.skip(!enabled('club'));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.clock.install();
  await page.goto('http://127.0.0.1:4406/featured/issue-002');
  const stage = page.locator('.stage');
  const expectPose = (action: string) => expect(stage).toHaveAttribute('data-action', action);
  await expectPose('facing');
  await page.clock.fastForward(30000);
  await expectPose('facing');
  const [year, road, person, now] = await page
    .locator('article > p')
    .evaluateAll((verses) =>
      verses.map(
        (p) =>
          p.getBoundingClientRect().top + scrollY - parseFloat(getComputedStyle(p).scrollMarginTop),
      ),
    );
  const readAt = async (top: number, action: string) => {
    await page.evaluate((top) => window.scrollTo({ top, behavior: 'instant' }), top);
    await expectPose(action);
  };
  await readAt(year * 0.5, 'wave');
  await readAt(year, 'wave');
  await page.clock.runFor(4500);
  await expectPose('wave');
  const autumn = stage.locator('.late');
  const dusk = stage.locator('.dusk');
  await readAt((year + road) / 2, 'turn');
  await page.clock.runFor(1600);
  const light = await autumn.evaluate((e) => Number(getComputedStyle(e).opacity));
  expect(light).toBeGreaterThan(0.4);
  expect(light).toBeLessThan(0.6);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(page.locator('html')).toHaveClass(/motion-paused/);
  await readAt(0, 'facing');
  await page.locator('#coda').evaluate((e) => e.scrollIntoView({ behavior: 'instant' }));
  await expectPose('gone');
  await expect(dusk).toHaveCSS('opacity', '1');
  await expect(page.locator('#replay')).toBeHidden();
  await readAt(road, 'walk');
  await expect(autumn).toHaveCSS('opacity', '1');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await expect(page.locator('html')).not.toHaveClass(/motion-paused/);
  await expectPose('walk');
  await page.clock.runFor(3500);
  await expectPose('walk');
  await expect(autumn).toHaveCSS('opacity', '1');
  await expect(dusk).toHaveCSS('opacity', '0');
  await readAt(person + (now - person) * 0.16, 'bend');
  await readAt(now, 'gone');
  await readAt(0, 'facing');
  await page.evaluate((top) => window.scrollTo({ top, behavior: 'instant' }), now);
  await page.clock.runFor(1100);
  await expectPose('gone');
  expect(await dusk.evaluate((e) => Number(getComputedStyle(e).opacity))).toBeGreaterThan(0.5);
  await readAt(road, 'walk');
  await readAt(year, 'wave');
  await expect(autumn).toHaveCSS('opacity', '0');
  await expect(dusk).toHaveCSS('opacity', '0');
  await readAt(0, 'facing');
});

test('the farewell plants the same foot after a fast jump and a return scroll', async ({
  page,
}) => {
  test.skip(!enabled('club'));
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.clock.install();
  await page.goto('http://127.0.0.1:4406/featured/issue-002');
  await expect(page.locator('.stage')).toHaveClass(/illustrated/);
  const canvas = page.locator('.stage canvas');
  // Observe the actual atlas tile and its projected position, excluding the
  // independently animated leaves and the offscreen shadow.
  await canvas.evaluate((element: HTMLCanvasElement) => {
    const ctx = element.getContext('2d')!;
    ctx.drawImage = new Proxy(ctx.drawImage, {
      apply(draw, target, args) {
        const [sheet, sx, sy, w, h] = args;
        if (sheet instanceof HTMLImageElement && sheet.src.endsWith('/farewell.webp')) {
          const { e, f } = ctx.getTransform();
          const tile = (sy / h) * (sheet.naturalWidth / w) + sx / w;
          element.dataset.footfall = [tile, Math.round(e), Math.round(f)].join(',');
        }
        return Reflect.apply(draw, target, args);
      },
    });
  });
  const jump = async (id: string) => {
    await page.locator(id).evaluate((e) => e.scrollIntoView({ behavior: 'instant' }));
    await page.clock.runFor(4300);
    return canvas.getAttribute('data-footfall');
  };
  const outbound = await jump('#stanza-road');
  expect(outbound).toMatch(/^120,/);
  expect(await jump('#stanza-person')).toMatch(/^152,/);
  expect(await jump('#stanza-road')).toBe(outbound);
});

test('the second edition remains readable without JavaScript', async ({ browser }) => {
  test.skip(!enabled('club'));
  const context = await browser.newContext({ javaScriptEnabled: false });
  try {
    const page = await context.newPage();
    await page.goto('http://127.0.0.1:4406/featured/issue-002');
    await expect(page.getByRole('article')).toContainText('那年风轻云淡，');
    await expect(page.getByRole('article')).toContainText('风却不是你。');
    await expect(page.locator('.coda-line')).toBeVisible();
    await expect(page.getByRole('button', { name: '开启风声与琴音' })).toBeHidden();
  } finally {
    await context.close();
  }
});
