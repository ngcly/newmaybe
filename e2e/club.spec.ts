import { expect, test, type Page, type Route } from './test';
import { enabled } from './apps';
import { INITIAL_ARTICLES, INITIAL_COMMENTS } from '../apps/club/src/test/initialArticles';

const clubUrl = 'http://127.0.0.1:4406/';

async function mockClubApi(page: Page) {
  await page.route('**/api/**', (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/articles') {
      return route.fulfill({ json: { articles: INITIAL_ARTICLES } });
    }
    const articleId = path.split('/')[3];
    return route.fulfill({
      json: { article: INITIAL_ARTICLES.find((article) => article.id === articleId), comments: [] },
    });
  });
}

test('Club accepts an empty server comment list and preserves a new comment against an old response', async ({
  page,
}) => {
  test.skip(!enabled('club'));
  let heldDetail: Route | undefined;
  let detailRequests = 0;
  await page.route('**/api/**', (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/articles') {
      return route.fulfill({ json: { articles: INITIAL_ARTICLES } });
    }
    if (path === '/api/articles/club-1/comments' && route.request().method() === 'POST') {
      return route.fulfill({
        status: 201,
        json: {
          comment: {
            id: 'new-comment',
            articleId: 'club-1',
            author: '测试文友',
            content: '新的评注',
            likes: 0,
            createdAt: '2026-09-20',
          },
        },
      });
    }
    if (path.endsWith('/like')) return route.fulfill({ json: { likes: 1 } });
    detailRequests += 1;
    if (detailRequests !== 2) {
      return route.fulfill({
        json: {
          article: INITIAL_ARTICLES.find((article) => article.id === path.split('/')[3]),
          comments: path.includes('/club-1')
            ? [
                {
                  id: 'new-comment',
                  articleId: 'club-1',
                  author: '测试文友',
                  content: '新的评注',
                  likes: 0,
                  createdAt: '2026-09-20',
                },
              ]
            : [],
        },
      });
    }
    heldDetail = route;
  });
  await page.goto(clubUrl);
  await page.getByText(INITIAL_ARTICLES[0].title, { exact: true }).click();
  await page
    .locator('button')
    .filter({ has: page.locator('svg.lucide-heart') })
    .first()
    .click();
  await expect.poll(() => Boolean(heldDetail)).toBe(true);
  await page
    .getByPlaceholder('写下此刻的共鸣、眉批或感悟... 慢笔深思，见字如晤。')
    .fill('新的评注');
  await page.getByRole('button', { name: '盖印题跋' }).click();
  // The form clears once the server confirms the post; until then the draft is a second match.
  await expect(page.getByRole('textbox', { name: '题跋内容' })).toHaveValue('');
  await expect(page.getByText('新的评注', { exact: true })).toBeVisible();
  await heldDetail!.fulfill({
    json: {
      article: INITIAL_ARTICLES[0],
      comments: [
        {
          id: 'stale-comment',
          articleId: 'club-1',
          author: '旧',
          content: '旧快照',
          likes: 0,
          createdAt: '2026-09-19',
        },
      ],
    },
  });
  await expect(page.getByText('新的评注', { exact: true })).toBeVisible();
  await expect(page.getByText('旧快照', { exact: true })).toHaveCount(0);

  await page.getByRole('button', { name: '返回雅集广场' }).click();
  await page.getByText(INITIAL_ARTICLES[1].title, { exact: true }).click();
  await expect(page.locator('#comments-section')).toContainText('案头尚留一泓清墨');
  await expect(page.locator('#comments-section')).not.toContainText('铅笔字终究会淡去');
});

test('Club reader resets position, shows complete quote preview, and keeps ink text readable', async ({
  page,
}) => {
  test.skip(!enabled('club'));
  await mockClubApi(page);
  await page.goto(clubUrl);
  await page.getByText(INITIAL_ARTICLES[0].title, { exact: true }).click();
  await page.getByTitle('生成精美金句书签便签').click();
  const canvas = page.locator('canvas');
  await expect(canvas).toBeVisible();
  const widths = await canvas.evaluate((element) => ({
    canvas: element.getBoundingClientRect().width,
    container: element.parentElement!.getBoundingClientRect().width,
  }));
  expect(widths.canvas).toBeLessThanOrEqual(widths.container);
  await page
    .locator('button')
    .filter({ has: page.locator('svg.lucide-x') })
    .last()
    .click();

  await page.getByTitle('排版与阅读偏好设置').click();
  await page.getByRole('button', { name: '松墨夜' }).click();
  await page.getByRole('button', { name: '关闭', exact: true }).click();
  await page.waitForTimeout(350);
  const colors = await page.locator('#comments-section h3').evaluate((heading) => ({
    actual: getComputedStyle(heading).color,
    expected: getComputedStyle(heading.closest('.club-reader-theme-ink')!).color,
  }));
  expect(colors.actual).toBe(colors.expected);

  await page.getByRole('button', { name: /翻阅续篇/ }).scrollIntoViewIfNeeded();
  await page.getByRole('button', { name: /翻阅续篇/ }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: INITIAL_ARTICLES[1].title })).toBeVisible();
  expect(await page.evaluate(() => scrollY)).toBe(0);
});

test('Club manual dark toggle updates reading palette with a light system preference', async ({
  page,
}) => {
  test.skip(!enabled('club'));
  await page.emulateMedia({ colorScheme: 'light' });
  await mockClubApi(page);
  await page.goto(clubUrl);
  await page.getByText(INITIAL_ARTICLES[0].title, { exact: true }).click();
  await page.getByTitle('排版与阅读偏好设置').click();
  await page.getByRole('button', { name: '羊皮暖' }).click();
  await page.getByRole('button', { name: '关闭', exact: true }).click();
  const reader = page.locator('.club-reader-theme-parchment');
  const background = () => reader.evaluate((element) => getComputedStyle(element).backgroundColor);
  // Measure the settled parchment colour, not a frame of its fade-in transition.
  await expect.poll(() => reader.evaluate((element) => element.getAnimations().length)).toBe(0);
  const before = await background();
  await page.getByRole('button', { name: '切换明暗主题' }).click();
  await expect(page.locator('html')).toHaveClass(/dark/);
  await expect.poll(background).not.toBe(before);
});

test('Club articles support keyboard links, reload and browser history', async ({ page }) => {
  test.skip(!enabled('club'));
  await page.route('**/api/**', (route) => {
    const path = new URL(route.request().url()).pathname;
    return route.fulfill({
      json:
        path === '/api/articles'
          ? { articles: INITIAL_ARTICLES }
          : { article: INITIAL_ARTICLES.find((a) => path.endsWith(a.id)), comments: [] },
    });
  });
  await page.goto(clubUrl);
  const link = page.getByRole('link', { name: INITIAL_ARTICLES[0].title, exact: true });
  await link.focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/articles\/club-1$/);
  await page.reload();
  await expect(
    page.getByRole('heading', { name: INITIAL_ARTICLES[0].title, exact: true }),
  ).toBeVisible();
  await page.goBack();
  await expect(
    page.getByRole('link', { name: INITIAL_ARTICLES[0].title, exact: true }),
  ).toBeVisible();
  await page.goForward();
  await expect(
    page.getByRole('heading', { name: INITIAL_ARTICLES[0].title, exact: true }),
  ).toBeVisible();
});

test('Club failed comment likes stay retryable', async ({ page }) => {
  test.skip(!enabled('club'));
  await page.route('**/api/**', (route) => {
    if (route.request().method() === 'POST')
      return route.fulfill({ status: 500, json: { error: '失败' } });
    return route.fulfill({
      json:
        new URL(route.request().url()).pathname === '/api/articles'
          ? { articles: INITIAL_ARTICLES }
          : { article: INITIAL_ARTICLES[0], comments: INITIAL_COMMENTS['club-1'] },
    });
  });
  await page.goto(clubUrl);
  await page.getByText(INITIAL_ARTICLES[0].title, { exact: true }).click();
  const like = page.getByTitle('与此题跋心念共鸣').first();
  await like.click();
  await expect(page.getByRole('alert')).toContainText('共鸣失败');
  await expect(like).toBeEnabled();
  await expect(like).toHaveAttribute('aria-pressed', 'false');
});

test('Club loads the next summary page once and fetches its body on demand', async ({ page }) => {
  test.skip(!enabled('club'));
  const offsets: number[] = [];
  const articles = Array.from({ length: 22 }, (_, i) => ({
    ...INITIAL_ARTICLES[0],
    id: `page-${i}`,
    title: `分页测试${i}`,
    content: `按需正文${i}`,
  }));
  await page.route('**/api/**', (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === '/api/articles') {
      const offset = Number(url.searchParams.get('offset'));
      offsets.push(offset);
      return route.fulfill({
        json: {
          articles: articles
            .slice(offset, offset + 20)
            .map((article) => ({ ...article, content: undefined })),
          nextOffset: offset === 0 ? 20 : null,
        },
      });
    }
    return route.fulfill({
      json: {
        article: articles.find((article) => url.pathname.endsWith(article.id)),
        comments: [],
      },
    });
  });
  await page.goto(clubUrl);
  await page.getByRole('button', { name: '加载更多篇章' }).click();
  await expect(page.getByRole('link', { name: '分页测试21', exact: true })).toBeVisible();
  expect(offsets).toEqual([0, 20]);
  await page.getByRole('link', { name: '分页测试21', exact: true }).click();
  await expect(page.getByText('按需正文21', { exact: true })).toBeVisible();
  const cache = await page.evaluate(() =>
    JSON.parse(localStorage.getItem('newmaybe_club_articles') || '[]'),
  );
  expect(cache).toHaveLength(0);
  expect(cache.every((article: object) => !('content' in article))).toBe(true);
});

test('Club keeps unrelated cloud articles when a like overlaps the initial fetch', async ({
  page,
}) => {
  test.skip(!enabled('club'));
  let held: Route | undefined;
  const cloudArticle = { ...INITIAL_ARTICLES[0], id: 'cloud-new', title: '云端新增文章' };
  await page.route('**/api/**', (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/articles') {
      if (!held) {
        held = route;
        return;
      }
      return route.fulfill({ json: { articles: [...INITIAL_ARTICLES, cloudArticle] } });
    }
    if (path.endsWith('/like')) return route.fulfill({ json: { likes: 999 } });
    return route.fulfill({ json: { article: INITIAL_ARTICLES[0], comments: [] } });
  });
  await page.goto('http://127.0.0.1:4406/articles/club-1');
  await expect.poll(() => Boolean(held)).toBe(true);
  await page
    .locator('button')
    .filter({ has: page.locator('svg.lucide-heart') })
    .first()
    .click();
  await held!.fulfill({ json: { articles: [...INITIAL_ARTICLES, cloudArticle] } });
  await page.getByRole('button', { name: '返回雅集广场' }).click();
  await expect(page.getByText('云端新增文章', { exact: true })).toBeVisible();
});
