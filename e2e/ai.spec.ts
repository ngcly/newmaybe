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
  await page.getByRole('textbox', { name: '消息', exact: true }).fill('请解释');
  await page.getByRole('button', { name: '发送', exact: true }).click();
  await expect(page.getByText(/【错误反馈】.*provider overloaded/)).toBeVisible();
  await expect(page.getByText('未完成的回答', { exact: true })).toHaveCount(0);
  const messages = await page.evaluate(() => JSON.stringify(localStorage));
  expect(messages).not.toContain('未完成的回答');
  expect(await page.evaluate(() => localStorage.getItem('newmaybe_free_turns_limit'))).toBeNull();
  await expect(page.getByRole('button', { name: '发送', exact: true })).toBeEnabled();
});

test('Capture Pad preserves input and a pending result when closed and reopened and after reload', async ({
  page,
}) => {
  test.skip(!enabled('ai'));
  await mockAI(page);
  let pending: Route | undefined;
  await page.route('**/api/chat', (route) => {
    pending = route;
  });
  await page.goto('http://127.0.0.1:4403/');
  await page.getByRole('button', { name: '灵感笔记', exact: true }).click();
  await page.getByRole('dialog').locator('textarea').fill('不能消失的灵感');
  await page.getByRole('button', { name: /格式化为 Markdown 笔记/ }).click();
  await expect.poll(() => Boolean(pending)).toBe(true);
  await page.getByRole('button', { name: '关闭', exact: true }).click();
  await pending!.fulfill({ json: { response: '生成的笔记正文' } });
  await page.getByRole('button', { name: '灵感笔记', exact: true }).click();
  await expect(page.getByRole('dialog').locator('textarea')).toHaveValue('不能消失的灵感');
  await expect(page.locator('pre')).toHaveText('生成的笔记正文');
  await page.reload();
  await page.getByRole('button', { name: '灵感笔记', exact: true }).click();
  await expect(page.getByRole('dialog').locator('textarea')).toHaveValue('不能消失的灵感');
  await expect(page.locator('pre')).toHaveText('生成的笔记正文');
});

for (const action of ['新对话', '停止回答'] as const) {
  test('AI discards late output after ' + action, async ({ page }) => {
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
    const send = page.getByRole('button', { name: '发送', exact: true });
    const input = page.getByRole('textbox', { name: '消息', exact: true });
    await input.fill('旧问题');
    await send.click();
    await expect.poll(() => Boolean(oldRequest)).toBe(true);
    await page.getByRole('button', { name: action, exact: true }).click();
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

test('AI shared reading sends bounded long references with source URLs', async ({ page }) => {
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
  await page.getByRole('button', { name: '共读作品' }).click();
  for (const doc of docs) await page.getByRole('button', { name: new RegExp(doc.title) }).click();
  await page.getByRole('button', { name: '完成', exact: true }).click();
  await page.getByLabel('消息', { exact: true }).fill('这些作品有哪些共同点？');
  await page.getByRole('button', { name: '发送', exact: true }).click();
  await expect(page.getByText('长文引用成功', { exact: true })).toBeVisible();
});

const ai = 'http://127.0.0.1:4403/';
const click = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click();
async function ask(page: Page, q: string) {
  await page.getByRole('textbox', { name: '消息', exact: true }).fill(q);
  await click(page, '发送');
}

test('AI edits a quoted card first and only formats it on an explicit follow-up', async ({
  page,
}) => {
  test.skip(!enabled('ai'));
  await mockAI(page);
  const questions: string[] = [];
  await page.route('**/api/chat', (route) => {
    const { messages } = route.request().postDataJSON();
    questions.push(messages.at(-1).content);
    return route.fulfill({
      contentType: 'text/event-stream',
      body: 'data: {"response":"今夜月色正温柔。"}\n\ndata: [DONE]\n\n',
    });
  });
  await page.goto(ai);
  const edit = '请帮我润色这句卡片文案：“今晚的月亮很好看。”只给一句。';
  await ask(page, edit);
  await expect(page.getByText('今夜月色正温柔。', { exact: true })).toBeVisible();
  await expect(page.getByLabel('卡片文字')).toHaveCount(0);
  await ask(page, '把上面这句话做成一张卡片');
  await expect(page.getByLabel('卡片文字')).toHaveValue('今夜月色正温柔。');
  expect(questions).toEqual([edit]);
  expect(
    await page.evaluate(() => JSON.parse(localStorage.getItem('newmaybe_free_turns_limit')!).count),
  ).toBe(1);
});

test('AI answers general questions without an index, restores distinct threads and rejects unlisted tools', async ({
  page,
}) => {
  test.skip(!enabled('ai'));
  await page.route('**/all-content.json', (r) => r.abort());
  await page.route('**/api/security', (r) => r.fulfill({ json: { required: false } }));
  const inputs: string[] = [];
  await page.route('**/api/chat', (r) => {
    inputs.push(r.request().postDataJSON().messages.at(-1).content);
    return r.fulfill({ json: { response: '翻译结果 [[tool:writer]] [[tool:unsafe]]' } });
  });
  await page.goto(ai);
  await ask(page, '帮我翻译 Hello');
  await expect(page.getByText('翻译结果', { exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: '禅意写作' })).toHaveAttribute(
    'href',
    /4325\/zen-writer/,
  );
  await expect(page.getByText(/unsafe/)).toHaveCount(0);
  await click(page, '新对话');
  await ask(page, '第一次来，带我逛逛');
  await expect(page.getByRole('link', { name: '主站文章' })).toBeVisible();
  await page.reload();
  await click(page, '历史对话');
  await click(page, '帮我翻译 Hello');
  await expect(page.getByText('翻译结果')).toBeVisible();
  expect(inputs).toEqual(['帮我翻译 Hello']);
});

test('AI preserves exact text across card edits, PNG export and the Studio handoff', async ({
  page,
}) => {
  test.skip(!enabled('ai') || !enabled('studio'));
  await mockAI(page);
  await page.setViewportSize({ width: 320, height: 750 });
  await page.goto(ai);
  await ask(page, '给我做一张竹青色的卡片，写“山水有相逢”');
  const text = page.getByRole('textbox', { name: '卡片文字' });
  await expect(text).toHaveValue('山水有相逢');
  await text.fill('一路顺风 & 平安');
  const download = page.waitForEvent('download');
  await click(page, '下载 PNG');
  expect((await download).suggestedFilename()).toMatch(/\.png$/);
  await ask(page, '换成墨色的竖版海报');
  await expect(page.getByRole('textbox', { name: '海报文字' })).toHaveValue('一路顺风 & 平安');
  const url = new URL(
    (await page.getByRole('link', { name: '工坊精修' }).last().getAttribute('href'))!,
  );
  expect(url.search).toBe('?tab=poster');
  expect(new URLSearchParams(url.hash.slice(1)).get('theme')).toBe('dark');
  await page.goto('http://127.0.0.1:4404/' + url.search + url.hash);
  await expect(page.locator('textarea').first()).toHaveValue('一路顺风 & 平安');
  expect(new URL(page.url()).hash).toBe('');
  await page.locator('#poster-quote').fill('平安 & 喜乐');
  const back = new URL(
    (await page.getByRole('link', { name: '带到 AI 园丁改稿' }).getAttribute('href'))!,
  );
  await page.goto(ai + back.hash);
  await expect(page.getByLabel('消息', { exact: true })).toHaveValue('平安 & 喜乐');
  await expect(page.getByRole('log')).toHaveCount(0);
});

test('AI uses published source text and can open the real graph node', async ({
  page,
  request,
}) => {
  test.skip(!enabled('ai') || !enabled('main') || !enabled('graph'));
  const index = await request.get('http://127.0.0.1:4401/all-content.json');
  await page.route('**/all-content.json', (r) => r.fulfill({ json: JSON.parse(indexBody) }));
  const indexBody = await index.text();
  await page.goto(ai);
  await ask(page, '我只记得一句“风却不是你”，出自哪首诗？');
  await expect(page.getByText('找到了，出自《那年，那人，那条路》。')).toBeVisible();
  await page.getByText('那年，那人，那条路', { exact: true }).click();
  await expect(page.locator('.passage')).toContainText('风却不是你');
  const href = new URL((await page.getByRole('link', { name: '图谱定位' }).getAttribute('href'))!);
  expect(href.searchParams.get('focus')).toBe('posts/that_year_that_person_that_road');
  await page.goto('http://127.0.0.1:4402/' + href.search);
  await expect(page.locator('g.active-selected')).toHaveCount(1);
  const back = new URL((await page.getByRole('link', { name: 'AI 共读' }).getAttribute('href'))!);
  await page.goto(ai + back.search);
  await expect(page.locator('.pins')).toContainText('那年，那人，那条路');
  await expect(page.getByRole('log')).toHaveCount(0);
});

test('AI reads real library chapters and remembers study plan progress', async ({
  page,
  request,
}) => {
  test.skip(!enabled('ai') || !enabled('study'));
  await mockAI(page);
  await page.route(/\/(library\.json|texts\/.*\.json)$/, async (route) => {
    const r = await request.get('http://127.0.0.1:4405' + new URL(route.request().url()).pathname);
    await route.fulfill({ json: await r.json() });
  });
  await page.goto(ai);
  await ask(page, '带我读《庄子》的《逍遥游》');
  await page.locator('.sources summary').click();
  await expect(page.locator('.passage')).toContainText('北冥有鱼');
  await ask(page, '再读下一章');
  await expect(page.locator('.sources summary').last()).toContainText('齐物论');
  await ask(page, '制定七天读书计划');
  await expect(page.getByRole('checkbox')).toHaveCount(7);
  await page.getByRole('checkbox').first().check();
  await page.reload();
  await expect(page.getByRole('checkbox').first()).toBeChecked();
  const link = new URL((await page.locator('.plan a').first().getAttribute('href'))!);
  expect(link.pathname).toBe('/book/zhuangzi/read/1');
  await page.goto('http://127.0.0.1:4405' + link.pathname);
  await expect(page.getByRole('link', { name: '和 AI 园丁共读本章' })).toHaveAttribute(
    'href',
    /book=zhuangzi&chapter=1/,
  );
});
test('AI imports a Lab draft only for editing and hands it back without overriding a saved draft', async ({
  page,
}) => {
  test.skip(!enabled('ai') || !enabled('lab'));
  await mockAI(page);
  const writer = 'http://127.0.0.1:4407/zen-writer/';
  await page.goto(writer);
  await page.locator('#editor').fill('我的待改草稿');
  await page.locator('#take').click();
  await page.locator('#sendToAIBtn').click();
  await expect(page.locator('#pass-note')).toContainText('由你决定是否发送');
  await page.context().route('http://localhost:4324/**', (r) => r.fulfill({ body: 'AI' }));
  const popup = page.waitForEvent('popup');
  await page.locator('#send').click();
  const tab = await popup;
  const outgoing = new URL(tab.url());
  expect(outgoing.origin).toBe('http://localhost:4324');
  expect(outgoing.search).toBe('');
  await tab.close();
  await page.locator('#editor').fill('本地原稿');
  await expect(page.locator('#saveStatus')).toHaveText('已保存于本机');
  await page.goto(ai + outgoing.hash);
  await expect(page.getByLabel('消息', { exact: true })).toHaveValue('我的待改草稿');
  await expect(page.getByRole('log')).toHaveCount(0);
  await click(page, '带着文字继续');
  const href = new URL((await page.getByRole('link', { name: '禅意写作' }).getAttribute('href'))!);
  expect(href.search).toBe('');
  await page.goto('http://127.0.0.1:4407' + href.pathname + href.hash);
  await expect(page).toHaveURL(writer);
  await expect(page.locator('#arrival-text')).toHaveText('我的待改草稿');
  await expect(page.locator('#editor')).toHaveValue('本地原稿');
  await page.locator('#cancel-arrival').click();
  await page.reload();
  await expect(page.locator('#arrival')).toBeHidden();
  await expect(page.locator('#editor')).toHaveValue('本地原稿');
});

test('AI migrates old chats into separate conversations and keeps manuscript edits across refresh', async ({
  page,
}) => {
  test.skip(!enabled('ai'));
  await mockAI(page);
  await page.addInitScript(() => {
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', 'yes');
    for (const [key, text] of [
      ['newmaybe_ai_messages', '旧问答'],
      ['newmaybe_ai_ego_messages', '旧对话'],
    ]) {
      localStorage.setItem(
        key,
        JSON.stringify([
          { id: 'welcome', role: 'assistant', text: '旧欢迎语', timestamp: '' },
          { id: 'u', role: 'user', text, timestamp: '' },
          { id: 'a', role: 'assistant', text: '历史回答', timestamp: '' },
        ]),
      );
    }
  });
  await page.goto(ai);
  await click(page, '历史对话');
  await expect(
    page.getByRole('dialog').getByRole('button', { name: '旧对话', exact: true }),
  ).toBeVisible();
  await page.getByRole('dialog').getByRole('button', { name: '旧问答', exact: true }).click();
  await expect(page.getByText('历史回答')).toBeVisible();
  await expect(page.getByText('旧欢迎语')).toHaveCount(0);
  await click(page, '新对话');
  await ask(page, '我要投稿：小楼听雨');
  await page.getByText('准备雅集草稿', { exact: true }).click();
  await expect(page.getByLabel('待导入正文')).toHaveValue('小楼听雨');
  await page.getByLabel('待导入正文').fill('小楼听雨，灯影微明。');
  await page.reload();
  await page.getByText('准备雅集草稿', { exact: true }).click();
  await expect(page.getByLabel('待导入正文')).toHaveValue('小楼听雨，灯影微明。');
  const url = new URL(
    (await page.getByRole('link', { name: '带到雅集，确认后导入' }).getAttribute('href'))!,
  );
  expect(url.pathname).toBe('/me');
  expect(new URLSearchParams(url.hash.slice(1)).get('draft')).toBe('小楼听雨，灯影微明。');
  expect(await page.evaluate(() => localStorage.getItem('newmaybe_ai_messages'))).toBeNull();
});

test('AI starts an everyday edit without waiting for the index and respects scoped actions', async ({
  page,
}) => {
  test.skip(!enabled('ai'));
  let index: Route | undefined;
  await page.route('**/all-content.json', (r) => {
    index = r;
  });
  await page.route('**/api/security', (r) => r.fulfill({ json: { required: false } }));
  await page.route('**/api/chat', (r) => {
    const { messages } = r.request().postDataJSON();
    expect(messages[0].content).not.toContain('[[tool:');
    expect(messages[0].content.length).toBeLessThan(200);
    return r.fulfill({ json: { response: '雨落窗前。[[tool:submit]][[tool:poster]]' } });
  });
  await page.goto(ai);
  await expect.poll(() => !!index).toBe(true);
  await ask(page, '请润色这句：“雨下到窗前。”只给正文。');
  await expect(page.getByText('雨落窗前。', { exact: true })).toBeVisible();
  await expect(page.locator('.tools a')).toHaveCount(0);
  await index!.fulfill({ json: [] });
});

test('AI retries a rate limit once on demand and keeps the next draft and quota intact', async ({
  page,
}) => {
  test.skip(!enabled('ai'));
  await mockAI(page);
  let count = 0;
  await page.route('**/api/chat', (r) => {
    const { messages } = r.request().postDataJSON();
    expect(messages.filter((m: { role: string }) => m.role === 'user')).toHaveLength(1);
    expect(messages.at(-1).content).toBe('读书有什么用？');
    if (!count++)
      return r.fulfill({
        status: 429,
        headers: { 'Retry-After': '3' },
        json: { error: 'Too many requests' },
      });
    return r.fulfill({ json: { response: '试着从感兴趣的书开始。' } });
  });
  await page.goto(ai);
  await ask(page, '读书有什么用？');
  await expect(page.getByText(/请在 3 秒后重试/)).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('newmaybe_free_turns_limit'))).toBeNull();
  const box = page.getByRole('textbox', { name: '消息', exact: true });
  await box.fill('下一条还没写完');
  await click(page, '重试');
  await expect(page.getByText('试着从感兴趣的书开始。')).toBeVisible();
  await expect(box).toHaveValue('下一条还没写完');
  expect(count).toBe(2);
  expect(
    await page.evaluate(() => JSON.parse(localStorage.getItem('newmaybe_free_turns_limit')!).count),
  ).toBe(1);
});

test('AI shares the last free turn with notes, keeps the last result on failure and still formats locally', async ({
  page,
}) => {
  test.skip(!enabled('ai'));
  await mockAI(page);
  await page.addInitScript(() => {
    localStorage.setItem(
      'newmaybe_free_turns_limit',
      JSON.stringify({ date: new Date().toDateString(), count: 19 }),
    );
    localStorage.setItem(
      'newmaybe_ai_capture_draft',
      JSON.stringify({ input: '桂花', output: '上次整理的笔记' }),
    );
  });
  const calls: string[] = [];
  let note: Route | undefined;
  await page.route('**/api/chat', (r) => {
    calls.push(r.request().postDataJSON().mode);
    if (calls.length === 1) {
      note = r;
      return;
    }
    return r.fulfill({ json: { response: '这是最后一次成功的回答' } });
  });
  await page.goto(ai);
  await click(page, '灵感笔记');
  await page.getByRole('button', { name: /格式化为 Markdown 笔记/ }).click();
  await expect.poll(() => !!note).toBe(true);
  await click(page, '关闭');
  await ask(page, '给我一个散步建议');
  await expect(page.getByText(/最后一次免费请求正在处理/)).toBeVisible();
  await note!.fulfill({ json: { response: '  ' } });
  await click(page, '灵感笔记');
  await expect(page.getByRole('dialog').getByRole('alert')).toContainText('已保留上一次的笔记');
  await expect(page.locator('pre')).toHaveText('上次整理的笔记');
  await click(page, '关闭');
  await click(page, '重试');
  await expect(page.getByText('这是最后一次成功的回答')).toBeVisible();
  await expect(page.getByText(/今日免费次数已用完/)).toBeVisible();
  await ask(page, '把上面这句话做成卡片');
  await expect(page.getByLabel('卡片文字')).toHaveValue('这是最后一次成功的回答');
  expect(calls).toEqual(['capture_md', 'garden_chat']);
});

test('AI retains constraints and source order across a reload without crossing threads', async ({
  page,
}) => {
  test.skip(!enabled('ai'));
  await mockAI(page);
  const requests: string[][] = [];
  await page.route('**/api/chat', (r) => {
    requests.push(
      r
        .request()
        .postDataJSON()
        .messages.map((m: { content: string }) => m.content),
    );
    return r.fulfill({ json: { response: '第' + requests.length + '次回答' } });
  });
  await page.goto(ai);
  await ask(page, '记住我给读书角起名叫松间书屋。');
  await expect(page.getByText('第1次回答')).toBeVisible();
  await page.reload();
  await ask(page, '这个名字如何？');
  await expect(page.getByText('第2次回答')).toBeVisible();
  expect(requests[1]).toContain('记住我给读书角起名叫松间书屋。');
  await click(page, '新对话');
  await ask(page, '这个名字如何？');
  await expect(page.getByText('第3次回答')).toBeVisible();
  expect(requests[2]).toHaveLength(2);
  expect(requests[2].join('')).not.toContain('松间书屋');
});
