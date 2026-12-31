// Opt-in only. Call exactly one model per question so a fallback cannot hide a failure.
import { readAIResponse } from '@newmaybe/ai-client';
import { modelInput, models } from '../inference';
import { finish } from '../lib/assistant';
import { examples, evaluationTurn } from './garden';

const target = process.argv[2];
if (target !== 'primary' && target !== 'fallback')
  throw Error('请指定 primary 或 fallback，每次运行会消耗 Workers AI 额度。');
const account = process.env.CLOUDFLARE_ACCOUNT_ID;
const token = process.env.CLOUDFLARE_API_TOKEN;
if (!account || !/^[a-f0-9]{32}$/i.test(account) || !token)
  throw Error('请设置 CLOUDFLARE_ACCOUNT_ID 和 CLOUDFLARE_API_TOKEN。');

const model = models[target];
const endpoint = 'https://api.cloudflare.com/client/v4/accounts/' + account + '/ai/run/' + model;
const turns = await Promise.all(examples.map(evaluationTurn));
let passed = 0;
console.log(model);
for (const [i, messages] of turns.entries()) {
  const example = examples[i];
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: JSON.stringify(modelInput(model, messages, 256)),
    redirect: 'error',
    signal: AbortSignal.timeout(30000),
  });
  if (!response.ok) throw Error('Workers AI 调用失败，HTTP ' + response.status);
  const text = finish(await readAIResponse(response), {}).text;
  const ok = example.check(text);
  if (ok) passed++;
  console.log('\n' + (ok ? '✓ ' : '✗ ') + example.name);
  console.log(example.question);
  console.log(text);
  console.log('人工复核 · ' + example.rubric);
}
console.log('\n可自动核对的约束通过 ' + passed + '/' + examples.length + '，请逐题复核语义。');
if (passed !== examples.length) process.exitCode = 1;
