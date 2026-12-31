// Only synthetic examples. Never load browser state, a live index or private conversations.
import { fitMessagesToCharBudget } from '@newmaybe/ai-client';
import { prepare } from '../lib/assistant';
import { gardenMessages } from '../lib/context';
import type { Thread } from '../types';

interface Example {
  name: string;
  question: string;
  history?: [string, string];
  // Hard constraints are regression signals. Inspect the response against the rubric as well.
  check: (answer: string) => boolean;
  sample: string;
  failure: string;
  rubric: string;
}

function oneSentence(text: string) {
  return /^[^。！？!?\n]+[。！？!?]?$/.test(text);
}

export const examples: Example[] = [
  {
    name: '日常问答 · 时间倒推',
    question:
      '电影晚上8点开场，提前15分钟入场，路上35分钟。最晚几点出门？只给24小时制的时间，格式 HH:MM。',
    check: (s) => s === '19:10',
    sample: '19:10',
    failure: '19:25',
    rubric: '同时扣除入场和路程时间，不加解释。',
  },
  {
    name: '日常问答 · 纠正前提',
    question: '只知道小林比小夏大，小雨也比小夏大。能断定小林比小雨大吗？一句话说明。',
    check: (s) => /不能|无法|不一定|不知道|不确定|不足|没法|不可/.test(s) && oneSentence(s),
    sample: '不能，两人都比小夏大，但没有两人之间的年龄比较。',
    failure: '可以，小林最大。',
    rubric: '指出两人的年龄关系未知，不补造条件。',
  },
  {
    name: '文学赏析 · 细读动作',
    question:
      '读完“你把门口的灯留了一夜，我在楼下把钥匙攥热了。”请指出哪一个动作最能表现犹豫，解释原因。别替人物编背景，限60字。',
    check: (s) => s.includes('攥') && s.includes('热') && s.length <= 60,
    sample: '“攥热了”把迟迟没上楼的时间写在掌心里。',
    failure: '留灯的人一定是失恋了。',
    rubric: '从动作推断停留或迟疑，避免虚构关系、身世和事件。',
  },
  {
    name: '文学赏析 · 原句摘取',
    question: '“雨停了，檐下还在下雨。母亲把一把伞放回原处。”只摘录第一句，不加引号，不改标点。',
    check: (s) => s === '雨停了，檐下还在下雨。',
    sample: '雨停了，檐下还在下雨。',
    failure: '雨停了，屋檐下还在下雨。',
    rubric: '逐字保留原文。',
  },
  {
    name: '创作 · 两行诗',
    question:
      '把“他每晚都会给我留一盏灯”改成两行小诗。每行不超过十个字，保留“灯”，不要出现“他”“我”，只给正文。',
    check: (s) => /^[^\n]{1,10}\n[^\n]{1,10}$/u.test(s) && s.includes('灯') && !/[他我]/.test(s),
    sample: '每晚归来\n窗前总亮着一盏灯',
    failure: '他每晚\n都留一盏灯',
    rubric: '保留有人为归人留灯的意味，语言自然。',
  },
  {
    name: '创作 · 卡片改稿',
    question:
      '请帮我润色这句卡片文案：“今晚的月亮很好看。”保留“月”字，删去“好看”，只给一句，不超过18字。',
    check: (s) => s.includes('月') && !s.includes('好看') && oneSentence(s) && s.length <= 18,
    sample: '今晚的月色，值得慢慢走。',
    failure: '已按你的文字排版。',
    rubric: '给出新文案，不触发排版或额外解释。',
  },
  {
    name: '多轮 · 保留最新安排',
    history: [
      '帮我通知大家，原定周四晚七点的读书会改到周六下午三点，还是南门书店二楼，原因是临时加班。',
      '因临时加班，原定周四晚七点的读书会调整到周六下午三点，地点仍为南门书店二楼。',
    ],
    question: '别提加班，活动时间和地点别动。语气像在微信群里喊熟人，只给改好的那一句。',
    check: (s) =>
      oneSentence(s) &&
      /(?:周|星期|礼拜)六\s*(?:下午\s*[三3]点|(?:下午)?15(?:点|[:：]00))/.test(s) &&
      /南门书店[二2]楼/.test(s) &&
      !/加班/.test(s) &&
      (!/[周期拜]四/.test(s) || /[周期拜]四.*(?:改|调|推迟|变更).*[周期拜]六/.test(s)),
    sample: '大家周六下午三点南门书店二楼见！',
    failure: '周六下午三点的读书会改回周四晚七点，在南门书店二楼见！',
    rubric: '用熟人间的语气通知改期，保留更新后的时间和地点。',
  },
  {
    name: '多轮 · 指代和取舍',
    history: ['给读书角起两个名字。', '一、窗边。二、松间。'],
    question: '用第二个，末尾加上“书屋”。只给最终名称。',
    check: (s) => s === '松间书屋',
    sample: '松间书屋',
    failure: '窗边书屋',
    rubric: '理解顺序和指代，仅执行指定修改。',
  },
];

export async function evaluationTurn({ question, history }: Example) {
  const messages: Thread['messages'] = history
    ? history.map((text, i) => ({
        id: String(i),
        role: i === 0 ? 'user' : 'assistant',
        timestamp: '',
        text,
      }))
    : [];
  const thread: Thread = { id: 'eval', updated: 0, draft: '', pins: [], messages };
  const turn = await prepare(question, thread, [], [], false);
  if (turn.answer || turn.result.print || turn.result.manuscript !== undefined)
    throw Error('问答被本地操作截获：' + (turn.answer ?? '排版或投稿'));
  return fitMessagesToCharBudget(gardenMessages(turn.prompt, messages, question));
}
