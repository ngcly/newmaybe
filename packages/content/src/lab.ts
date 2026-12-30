// Note: see .agents/notes/implemented/2026-12-30-lab.md
// Only public identifiers live here. Text, gestures and artwork belong to Lab.
export const editions = {
  train: {
    id: 'fragments/240610-train',
    name: '来不及看清',
    slug: 'train',
    page: 'floating-verse',
    enabled: true,
  },
  snow: {
    id: 'posts/snowflake_song',
    name: '落雪有回声',
    slug: 'snow',
    page: 'floating-verse',
    enabled: true,
  },
  quiet: {
    id: 'fragments/240620-quiet',
    name: '夜里的一句话',
    slug: 'quiet',
    page: 'audio-zen',
    enabled: true,
  },
  rain: {
    id: 'fragments/240601-rain',
    name: '一张还没写字的纸',
    slug: 'rain',
    page: 'ink-flow',
    enabled: true,
  },
} as const;
export type Edition = Omit<(typeof editions)[keyof typeof editions], 'enabled'> & {
  enabled: boolean;
};
export function publicEditions(entries: readonly Edition[] = Object.values(editions)) {
  const slugs = new Set<string>(),
    sources = new Set<string>();
  return entries.filter((item) => {
    if (!item.enabled) return false;
    if (!/^[a-z0-9-]+$/.test(item.slug) || slugs.has(item.slug) || sources.has(item.id))
      throw Error('Lab 实验编号或原作重复 · ' + item.slug);
    slugs.add(item.slug);
    sources.add(item.id);
    return true;
  });
}
export function experimentFor(id: string) {
  const item = publicEditions().find((e) => e.id === id);
  if (item)
    return {
      name: item.name,
      url: 'https://lab.newmaybe.com/' + item.page + '/?piece=' + item.slug,
    };
}
