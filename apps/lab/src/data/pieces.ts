import { editions, publicEditions } from '@newmaybe/content/lab';
export const train = {
  ...editions.train,
  question: '如果车窗能多停一秒，你想看清什么？',
  title: '念头',
  lines: [
    '人在高铁上，速度快得让沿途的事物来不及被看清楚。',
    '我想，生活里大多数的遗憾，大概也是这样发生的。',
  ],
} as const;
export const snowy = { ...editions.snow, title: '雪花谣', refrain: [3, 5] } as const;
export const quiet = {
  ...editions.quiet,
  title: '念头',
  question: '今晚，有哪句话只想讲给自己听？',
  lines: [
    '有些事，要等到足够安静的夜里，才能在心里讲给自己听。',
    '不是秘密，只是还没准备好被语言触碰。',
  ],
} as const;
export const rain = {
  ...editions.rain,
  title: '念头',
  lines: [
    '窗外的雨把城市洗得像一张还没写字的白纸。',
    '\n\n我忽然很想把今天空着，不做任何事，只是在雨声里坐着。',
  ],
} as const;
const summaries = {
  train: ['高铁上的念头', '停在一扇亮窗前'],
  snow: ['《雪花谣》', '在第二场雪里，找到你拨过的字'],
  quiet: ['深夜的念头', '敲一次磬，听余音散尽'],
  rain: ['咸宁的雨', '让一笔墨散去，或留在纸上'],
};
export const archive = publicEditions()
  .filter((e) => e.slug !== train.slug)
  .map((e) => ({
    ...e,
    href: '/' + e.page + '/?piece=' + e.slug,
    source: summaries[e.slug][0],
    action: summaries[e.slug][1],
  }));
