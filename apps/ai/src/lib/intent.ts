// Note: see .agents/notes/implemented/2026-12-31-ai-garden-quality.md
import type { Print } from '../types';
import { printIntent, siteTour, suggest, type Tool } from './tools';

// Look for commands in the instruction. Quoted text, titles and pasted drafts are data.
function instruction(input: string) {
  const masked = input.replace(/“[^”]*”|「[^」]*」|"[^"]*"|《[^》]*》/g, '…');
  const head = masked.split(/[：:\n]/, 1)[0].trim();
  return head &&
    /投稿|投给雅集|文案|正文|卡片|贺卡|海报|明信片|纸签|翻译|润色|改写|点评|分析|修改/.test(head)
    ? head
    : masked.trim();
}

const discussion =
  /解释|意思|分析|点评|评论|评价|评估|解读|赏析|比较|对比|为什么|为何|怎么看|翻译|注释|不同|区别|异同|总结|建议|原因|问题|失败|被拒|退稿|怎么办|怎么样|如何改|优缺点|是否|能否改|适合|润色|改写|改稿|修改|重写|续写|扩写|缩写/;
const writing =
  /创作一|写(?:[一两几三四五六七八九十个首段篇封条句\d]|点文案)|(?:帮我|给我|请)写(?!作|…)|(?:给|来|拟)[一两几三四五十个段条句首篇我\d]{0,6}(?:开头|结尾|文案|标题|句子|思路)/;
function submission(command: string) {
  const text = command
    .replace(/[，,。！？!?\s]/g, '')
    .replace(/^(?:请)?(?:帮我|我?想要?|我?要|准备)?/, '');
  return (
    /^(?:(?:在|向|给|去)?(?:文友)?雅集)?(?:怎么|如何|在哪里?)?投稿(?:到(?:文友)?雅集|入口|流程|步骤|指南|吗|呢|吧)?$/.test(
      text,
    ) ||
    /^(?:把|将)?(?:(?:上面|上文|刚才|上一条)的?)?(?:这[段首篇句份])?(?:文字|诗|文章|草稿|作品)?(?:投稿|投给(?:文友)?雅集)$/.test(
      text,
    )
  );
}
const navigation =
  /打开|带我去|在哪里|在哪|哪里可以|去哪[儿里]|入口|想去|想找|有什么工具|进入|去书房|^(?:我)?(?:想|要)?(?:安静|专注|沉浸)(?:地)?写作[。！! ]*$|^我要写作[。！! ]*$/;

interface Intent {
  kind: 'answer' | 'lookup' | 'tour' | 'navigate' | 'submit' | 'print';
  query: string;
  tools: Tool[];
  print?: Print;
  manuscript?: string;
}

export function routeIntent(input: string, previous?: Print): Intent {
  const command = instruction(input);
  // Keep original titles and quotes for source lookup, but never treat a draft as a site query.
  const suppliedText =
    /[：:\n]/.test(input) &&
    /翻译|润色|改写|改稿|点评|修改|重写/.test(command) &&
    !/站内|原文|参考|书房|第.+期|共读|出自|出处|《/.test(input.split(/[：:\n]/, 1)[0]);
  const answer: Intent = { kind: 'answer', query: suppliedText ? command : input, tools: [] };
  if (
    discussion.test(command) ||
    /(?:不要|不用|别|不想|无需).*(?:投稿|打开|卡片|海报|排版|投给)/.test(command)
  ) {
    return answer;
  }

  if (submission(command)) {
    const body = input.match(/[：:\n]\s*([\s\S]+)/)?.[1];
    return { kind: 'submit', query: command, tools: ['submit', 'club'], manuscript: body };
  }

  const print = printIntent(command, input, previous);
  if (print) return { kind: 'print', query: command, tools: [], print };
  if (writing.test(command)) return answer;
  const actions = suggest(command);
  if (siteTour(command)) return { kind: 'tour', query: command, tools: actions };
  if (actions.length && navigation.test(command))
    return { kind: 'navigate', query: input, tools: actions };
  // Merely mentioning an object does not authorize formatting it or preparing a submission.
  if (actions.some((id) => id === 'submit' || id === 'card' || id === 'poster')) return answer;
  return { kind: 'lookup', query: input, tools: actions };
}
