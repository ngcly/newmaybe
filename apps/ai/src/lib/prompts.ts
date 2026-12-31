// Note: see .agents/notes/implemented/2026-12-31-ai-garden-context.md
import { suggest, tools, type Tool } from './tools';

const outputOnly =
  /只(?:给|需|要(?:正文|一|结果)|输出|返回|摘录|保留)|仅(?:给|输出|返回)|不要解释|不加解释/;
const edit = /润色|改写|改稿|修改|重写|扩写|缩写|续写|翻译|再短|更简|改成.*(?:诗|文|句|语气|散文)/;
const discuss =
  /细读|赏析|品读|评析|意象|表达效果|表现.*动作|动作.*表现|(?:解读|点评|比较|对比).*(?:《|诗|文案|篇|原文|句|作品|段)/;
const site =
  /newmaybe|站内|本站|网站|工具|入口|书房|工坊|实验室|禅意写作|数字花园|思维图谱|图谱|文友雅集/i;

export function promptFor(
  input: string,
  query: string,
  extra: string,
  actions: Tool[],
  printing: boolean,
) {
  const lines = [extra];
  const focused = outputOnly.test(input);
  if (!printing) {
    if (edit.test(query))
      lines.push(
        '先看清谁为谁做了什么。改写要保留原意、人物关系和具体动作，沿用原来的语气，别添加情节。直接给成品。',
      );
    else if (discuss.test(query))
      lines.push(
        '直接引用关键字词，解释它们为什么有效，不复述问题。不要补写原文没有的动作或经历。',
      );
    else if (/写.{0,6}(诗|句|文案|开头|信|段)|创作/.test(query))
      lines.push('直接写成品，注意节奏和具体细节，少用抽象的形容词。');
    if (focused)
      lines.push(
        '严格遵守用户的格式、数量和字数要求。只输出所要求的正文，不加标题、备选版本、解释或工具建议。',
      );
    if (/(?:不超过|限|最多)\s*\d+\s*字|\d+\s*字以内/.test(input))
      lines.push('字数上限包含标点，留出余量。');
  }

  // A mention inside supplied copy does not make it a navigation request.
  const topic = query.replace(/“[^”]*”|「[^」]*」|"[^"]*"|《[^》]*》/g, '');
  const candidates: Tool[] = [];
  if (!printing && !focused) {
    if (site.test(topic) || actions.length) {
      const relevant = [...new Set([...actions, ...suggest(topic)])].slice(0, 4);
      candidates.push(...relevant);
      if (relevant.length) {
        lines.push('仅在有帮助时在末尾单独一行写 [[tool:英文id]]，最多三个，由界面提供入口。');
        for (const id of relevant) lines.push(id + ' ' + tools[id][0] + ' · ' + tools[id][2]);
      }
    } else if (edit.test(topic)) {
      // Writing can continue in the editor, without advertising it in every prompt.
      candidates.push('writer');
    }
  }
  return { instructions: lines.filter(Boolean).join('\n'), candidates };
}
