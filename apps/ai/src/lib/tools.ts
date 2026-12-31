// Note: see .agents/notes/implemented/2026-12-29-ai-garden.md
import { resolveSubdomainBrowser as resolve } from '@newmaybe/content/utils';
import type { Palette, Print } from '../types';

const main = 'https://newmaybe.com';
const studio = 'https://studio.newmaybe.com/?tab=';
const lab = 'https://lab.newmaybe.com';
export const study = 'https://study.newmaybe.com';
export const club = 'https://club.newmaybe.com';
const graph = 'https://graph.newmaybe.com';

// Models may suggest an id. Only this registry can create tool destinations.
export const tools = {
  about: ['关于 Lin', main + '/about/', '网站缘起和写作理念'],
  writing: ['主站文章', main + '/writing/', '诗歌、散文和随笔'],
  notes: ['花园笔记', main + '/garden/?tab=notes', '笔记与随想'],
  garden: ['数字花园', main + '/garden/', '浏览内容脉络'],
  graph: ['思维图谱', graph + '/', '查看作品连接，或在沙盒添加想法'],
  library: ['书目索引', study + '/books', '查找古籍，按章阅读'],
  path: ['进阶路径', study + '/path', '按阶段规划学习'],
  practice: ['仿写修炼', study + '/practice', '练习与 AI 点评'],
  verse: ['诗文工具', study + '/tools', '书房里的诗文辅助工具'],
  writer: ['禅意写作', lab + '/zen-writer/', '专注写作，草稿保存在本机'],
  sound: ['声音实验', lab + '/audio-zen/', '体验声音交互'],
  ink: ['水墨实验', lab + '/ink-flow/', '体验水墨交互'],
  float: ['浮动诗句', lab + '/floating-verse/', '体验诗句互动'],
  card: ['制作卡片', studio + 'card', '编辑纸签并导出图片'],
  poster: ['设计海报', studio + 'poster', '调整文案、主题和画幅'],
  format: ['中英文排版', studio + 'formatter', '调整标点和中英文间距'],
  inspiration: ['灵感引擎', studio + 'inspiration', '获取创作提示'],
  assets: ['素材库', studio + 'assets', '浏览工坊素材'],
  club: ['文友雅集', club + '/', '阅读社区公开作品和评论'],
  featured: ['一期一文', club + '/featured', '沉浸式阅读精选作品'],
  archive: ['往期精选', club + '/featured/archive', '浏览历史期次'],
  submit: ['我的文稿', club + '/me', '邮箱验证登录，新建文稿，作者确认后提交审核'],
} as const;
export type Tool = keyof typeof tools;
export const isTool = (key: string): key is Tool => Object.hasOwn(tools, key);
const studioTools = ['card', 'poster', 'format', 'inspiration', 'assets'] as const;
export const destinations = ['writer', 'card', 'poster', 'format', 'graph', 'submit'] as const;
export type Destination = (typeof destinations)[number];
export function transfer(tool: Destination, text: string, theme: Palette = 'paper') {
  const url = new URL(resolve(tools[tool][1]));
  url.hash = new URLSearchParams({ draft: text, theme }).toString();
  return url.href;
}
export const graphLink = (id: string) => resolve(graph + '/?focus=' + encodeURIComponent(id));
export const chapterLink = (id: string, index: number) =>
  study + '/book/' + encodeURIComponent(id) + '/read/' + index;
export function originLink(raw: string) {
  try {
    const url = new URL(raw);
    if ([main, club, study].includes(url.origin)) return resolve(url.href);
  } catch {
    /* Malformed cached link. */
  }
  return undefined;
}
function palette(query: string, fallback: Palette = 'paper'): Palette {
  if (/绿|竹|青色/.test(query)) return 'bamboo';
  if (/黑|暗色|深色|夜色|墨色/.test(query)) return 'dark';
  if (/赭|暖色|棕色|橙色|秋色/.test(query)) return 'ochre';
  if (/纸白|白色|浅色|素纸/.test(query)) return 'paper';
  return fallback;
}
export function printIntent(query: string, original: string, previous?: Print) {
  const create =
    /(?:做|制作|生成|设计|排成|制成|变成|改成|换成|排版|转成|来一张|给我一张).*(?:海报|卡片|贺卡|明信片|纸签)|(?:海报|卡片|贺卡|明信片|纸签)(?:排版|制作|[，, ]*写…|[，, ]*内容)/.test(
      query,
    );
  const edit =
    previous &&
    /改成|换成|第.个|第.种|第二|改为|换个|换一|换.*色|调整|再短|再长|更简|更含蓄|竖版|横版/.test(
      query,
    );
  if (!create && !edit) return;
  const kind = /海报/.test(query)
    ? 'poster'
    : /卡片|贺卡|明信片|纸签/.test(query)
      ? 'card'
      : previous?.kind;
  if (!kind || /怎么|如何|在哪|是什么|翻译|是什么意思|不[用要].*(卡片|海报)|打开|入口/.test(query))
    return;
  const theme = palette(query, previous?.theme);
  const quote =
    original.match(/[“「"]([^”」"]+)[”」"]/)?.[1] ??
    original.match(
      /(?:写|内容|文字|文案|正文|用这句话|卡片|贺卡|明信片|纸签|海报)[：:]\s*([\s\S]+)/,
    )?.[1];
  const order = query.match(/第([一二三123])/)?.[1];
  const selected = order ? previous?.options?.['一二三123'.indexOf(order) % 3] : undefined;
  const reuse =
    previous &&
    (theme !== previous.theme || /竖版|横版|换成海报|改成卡片/.test(query)) &&
    !/重写|改写|再写|润色|更简|更短/.test(query);
  const text = quote || selected || (reuse ? previous.text : '');
  return {
    kind: (/竖版/.test(query) ? 'poster' : /横版/.test(query) ? 'card' : kind) as Print['kind'],
    theme,
    text,
    options: quote ? undefined : previous?.options,
  };
}
export function siteTour(q: string) {
  return /^(?:我)?第一次来(?:这里|本站|\s*newmaybe)?[。！! ]*$|带我逛逛(?:这里|本站|网站)?[。！! ]*$|探索网站$|这个网站.*(能做什么|有哪些功能)|newmaybe.*(做什么|有哪些功能|什么网站|逛逛)|全站导览/i.test(
    q,
  );
}
export function suggest(q: string): Tool[] {
  if (siteTour(q)) return ['writing', 'graph', 'library', 'writer', 'card', 'club'];
  const rules: [RegExp, Tool[]][] = [
    [/投稿|投给|发表|我的文稿|作者中心/, ['submit', 'club']],
    [/一期一文|往期精选|第[一二12]期|沉浸.*(阅读|诗)/, ['featured', 'archive']],
    [/雅集|文友|社区|club\b/i, ['club', 'featured']],
    [/图谱|沙盒|关联网络/, ['graph']],
    [/仿写|练笔|写作练习|写作能力/, ['practice', 'writer']],
    [/格律|平仄|押韵|诗文工具/, ['verse']],
    [/书房|古籍|古文|书目|阅读计划|研习计划/, ['library', 'path']],
    [/水墨/, ['ink']],
    [/白噪音|听雨|声音实验|冥想|环境音|禅音/, ['sound']],
    [/浮动诗|浮游诗|漂浮/, ['float']],
    [/实验田|实验室/, ['ink', 'sound', 'float', 'writer']],
    [/专注写|静.*写|禅意写作|写作空间|沉浸.*写|继续写作/, ['writer']],
    [/排版|混排|标点规范/, ['format']],
    [/素材库/, ['assets']],
    [/创作工坊/, [...studioTools]],
    [/灵感|没思路/, ['inspiration']],
    [/海报/, ['poster']],
    [/卡片|贺卡|明信片/, ['card']],
    [/了解\s*lin|关于\s*lin|lin\s*是谁|作者是谁|建站|网站缘起/i, ['about', 'writing']],
    [/笔记/, ['notes']],
    [/数字花园/, ['garden', 'graph']],
  ];
  return [...new Set(rules.flatMap(([test, ids]) => (test.test(q) ? ids : [])))].slice(0, 6);
}
