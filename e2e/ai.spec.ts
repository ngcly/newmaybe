import { expect, test, type Page, type Route } from './test';
import { enabled } from './apps';
import { validateMessages } from '../apps/ai/src/worker';

async function mockAI(page: Page) {
  await page.route('**/all-content.json', (route) => route.fulfill({ json: [] }));
  await page.route('**/api/security', (route) => route.fulfill({ json: { required: false } }));
}

test('AI recovers from structurally invalid conversation caches', async ({ page }) => {
  test.skip(!enabled('ai'));
  await page.addInitScript(() => localStorage.setItem('newmaybe_ai_messages', '{}'));
  await page.route('**/all-content.json', (route) => route.fulfill({ json: [] }));
  await page.goto('http://127.0.0.1:4403/');
  await expect(page.getByRole('button', { name: '发送', exact: true })).toBeVisible();
});

test('AI surfaces a stream error without saving partial output as an answer or consuming a turn', async ({
  page,
}) => {
  test.skip(!enabled('ai'));
  await mockAI(page);
  await page.route('**/api/chat', (route) =>
    route.fulfill({
      contentType: 'text/event-stream',
      body: 'data: {"response":"未完成的回答"}\n\nevent: error\ndata: {"message":"provider overloaded"}\n\n',
    }),
  );
  await page.goto('http://127.0.0.1:4403/');
  await page.getByPlaceholder('向您的个人知识 Agent 终端提问...').fill('请解释');
  await page.getByRole('button', { name: '发送', exact: true }).click();
  await expect(page.getByText(/【错误反馈】.*provider overloaded/)).toBeVisible();
  await expect(page.getByText('未完成的回答', { exact: true })).toHaveCount(0);
  const messages = await page.evaluate(() => localStorage.getItem('newmaybe_ai_messages'));
  expect(messages).not.toContain('未完成的回答');
  expect(await page.evaluate(() => localStorage.getItem('newmaybe_free_turns_limit'))).toBeNull();
  await expect(page.getByRole('button', { name: '发送', exact: true })).toBeEnabled();
});

test('Capture Pad preserves input and a pending result across tabs and reload', async ({
  page,
}) => {
  test.skip(!enabled('ai'));
  await mockAI(page);
  let pending: Route | undefined;
  await page.route('**/api/chat', (route) => {
    pending = route;
  });
  await page.goto('http://127.0.0.1:4403/');
  await page.getByRole('button', { name: '灵感捕获', exact: true }).click();
  await page.locator('textarea:visible').fill('不能消失的灵感');
  await page.getByRole('button', { name: /格式化为 Markdown 笔记/ }).click();
  await expect.poll(() => Boolean(pending)).toBe(true);
  await page.getByRole('button', { name: '问答终端', exact: true }).click();
  await pending!.fulfill({ json: { response: '生成的笔记正文' } });
  await page.getByRole('button', { name: '灵感捕获', exact: true }).click();
  await expect(page.locator('textarea:visible')).toHaveValue('不能消失的灵感');
  await expect(page.locator('pre')).toHaveText('生成的笔记正文');
  await page.reload();
  await page.getByRole('button', { name: '灵感捕获', exact: true }).click();
  await expect(page.locator('textarea:visible')).toHaveValue('不能消失的灵感');
  await expect(page.locator('pre')).toHaveText('生成的笔记正文');
});

for (const mode of ['chat', 'ego'] as const) {
  test(`AI ${mode} ignores a response after clearing and accepts a new request`, async ({
    page,
  }) => {
    test.skip(!enabled('ai'));
    await mockAI(page);
    let oldRequest: Route | undefined;
    await page.route('**/api/chat', (route) => {
      if (!oldRequest) {
        oldRequest = route;
        return;
      }
      return route.fulfill({ json: { response: '新会话回答' } });
    });
    page.on('dialog', (dialog) => dialog.accept());
    await page.goto('http://127.0.0.1:4403/');
    if (mode === 'ego') await page.getByRole('button', { name: '自我对撞', exact: true }).click();
    const send = page.getByRole('button', { name: mode === 'chat' ? '发送' : '对撞', exact: true });
    const input = page.getByPlaceholder(
      mode === 'chat'
        ? '向您的个人知识 Agent 终端提问...'
        : '说出你此刻偏激、不成熟或全新的灵感观点...',
    );
    await input.fill('旧问题');
    await send.click();
    await expect.poll(() => Boolean(oldRequest)).toBe(true);
    if (mode === 'chat') await page.getByTitle('清空对话历史').click();
    else await page.getByRole('button', { name: '清空对撞记录', exact: true }).click();
    await expect(input).toBeEditable();
    await input.fill('新问题');
    await expect(send).toBeEnabled();
    await send.click();
    await expect(page.getByText('新会话回答', { exact: true })).toBeVisible();
    await oldRequest!.fulfill({ json: { response: '旧会话回答不应出现' } }).catch(() => {});
    await page.waitForTimeout(150);
    await expect(page.getByText('旧会话回答不应出现', { exact: true })).toHaveCount(0);
    await expect(page.getByText(/【错误反馈】|【对撞机故障】/)).toHaveCount(0);
  });
}

test('EgoMirror sends bounded long references with source URLs', async ({ page }) => {
  test.skip(!enabled('ai'));
  const docs = Array.from({ length: 4 }, (_, index) => ({
    id: `posts/${index}`,
    title: `山间随笔${index}`,
    type: 'posts',
    category: '随笔',
    url: `https://newmaybe.com/writing/${index}`,
    pubDate: '2026-09-21',
    content: '山间'.repeat(20_000),
  }));
  await page.route('**/all-content.json', (route) => route.fulfill({ json: docs }));
  await page.route('**/api/security', (route) => route.fulfill({ json: { required: false } }));
  await page.route('**/api/chat', (route) => {
    const payload = route.request().postDataJSON();
    expect(validateMessages(payload.messages)).not.toBeNull();
    expect(Buffer.byteLength(route.request().postData()!)).toBeLessThanOrEqual(32 * 1024);
    for (const doc of docs) expect(payload.messages[0].content).toContain(doc.url);
    return route.fulfill({ json: { response: '长文引用成功' } });
  });
  await page.goto('http://127.0.0.1:4403/');
  await expect(page.getByRole('button', { name: '发送', exact: true })).toBeEnabled();
  await page.getByRole('button', { name: '自我对撞', exact: true }).click();
  await page.getByPlaceholder('说出你此刻偏激、不成熟或全新的灵感观点...').fill('山间随笔');
  await page.getByRole('button', { name: '对撞', exact: true }).click();
  await expect(page.getByText('长文引用成功', { exact: true })).toBeVisible();
});
