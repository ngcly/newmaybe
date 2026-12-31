import { expect, test } from 'vitest';
import { evaluationTurn, examples } from './garden';
import { validateMessages } from '../worker';

test.each(examples)('$name', async (example) => {
  const messages = await evaluationTurn(example);
  expect(validateMessages(messages)).toEqual(messages);
  expect(messages.at(-1)?.content).toBe(example.question);
  expect(messages.slice(1, -1).map((m) => m.content)).toEqual(example.history ?? []);
  expect(example.check(example.sample)).toBe(true);
  expect(example.check(example.failure)).toBe(false);
});
