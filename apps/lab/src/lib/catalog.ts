import { localIsoDate } from '@newmaybe/content/authoring';
import { parseCitation } from '@newmaybe/content/citation';
export function refrains(body: string, expected: readonly [number, number]) {
  const parts = body.split('\n\n');
  const [first, last] = expected;
  const a = parts[first - 1],
    b = parts[last - 1];
  const start = (n: number) => parts.slice(0, n - 1).reduce((size, p) => size + p.length + 2, 0);
  if (
    !a ||
    a !== b ||
    a.split('\n').length !== 6 ||
    !a.startsWith('雪花飘啊飘，') ||
    parts.filter((p) => p === a).length !== 2 ||
    last !== first + 2 ||
    !parts[first]?.startsWith('当年雪泥') ||
    !parts[first - 2]?.endsWith('你快乐的眉梢。') ||
    !parts[last]?.startsWith('记忆随风')
  )
    throw Error(
      '请核对 Lab 实验选文 posts/snowflake_song · 第 ' + first + '、' + last + ' 节及其上下文',
    );
  return { parts: parts.slice(first - 1, last), starts: [start(first), start(last)] };
}
export type Source = {
  id: string;
  body?: string;
  data: { title?: string; pubDate: Date; draft: boolean };
};
export function publish(
  piece: { id: string; title: string; lines?: readonly string[] },
  entry: Source | undefined,
) {
  const [type, slug] = piece.id.split('/');
  const error = () => Error('请核对 Lab 实验选文、发布状态与段落 · ' + piece.id);
  if (
    !entry ||
    entry.data.draft ||
    entry.id !== slug ||
    !entry.body?.trim() ||
    (entry.data.title && entry.data.title !== piece.title)
  )
    throw error();
  const body = entry.body
    .replace(/\r\n?/g, '\n')
    .replace(/ {2}\n/g, '\n')
    .replace(/\n+$/, '');
  const lines = piece.lines?.map((line, n) => {
    const start = piece.lines!.slice(0, n).join('').length;
    const part = body.slice(start, start + line.length);
    if (part !== line) throw Error(error().message + ' · 第 ' + (n + 1) + ' 句');
    return part;
  });
  if (lines && lines.join('') !== body) throw error();
  const path = type === 'posts' ? 'writing/' + slug + '/' : 'fragments/#' + slug;
  const citation = parseCitation(
    JSON.stringify({
      version: 1,
      title: piece.title,
      author: 'newmaybe',
      source: type === 'posts' ? '《' + piece.title + '》' : '念头',
      date: localIsoDate(entry.data.pubDate),
      url: 'https://newmaybe.com/' + path,
    }),
  );
  if (!citation) throw error();
  return { body, citation, lines };
}
