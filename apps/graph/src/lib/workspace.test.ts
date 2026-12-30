import { describe, expect, it } from 'vitest';
import { parsePublicGarden } from './graph-index';
import { through, yearsOf } from './period';
import { locate, publicPath } from '../scripts/navigation';
import { backupOf, restoreArchive, templateOf } from './workspace';
import { parseGardenData } from '../scripts/graph-data';
const nodes = ['2012', '2016', '2026'].map((yr, i) => ({
  id: 'posts/' + i,
  title: '原作' + i,
  date: yr + '-06-01',
  preview: '原文' + i,
  url: 'https://newmaybe.com/writing/' + i + '/',
  kind: '诗歌',
  group: 'posts',
  tags: [],
}));
const links = [
  { source: 'posts/1', target: 'posts/0' },
  { source: 'posts/0', target: 'posts/1' },
  { source: 'posts/2', target: 'posts/1' },
];
const index = parsePublicGarden({ nodes, links, trails: [], relations: [] });
describe('Graph recorded years', () => {
  it('drops invisible ends, recomputes adjacency and keeps original directions', () => {
    expect(yearsOf(index)).toEqual(['2012', '2016', '2026']);
    const early = through(index, '2012');
    expect(early.links).toEqual([]);
    expect(early.singles).toHaveLength(1);
    const mid = through(index, '2016');
    expect(mid.doubles).toHaveLength(1);
    expect(mid.links).toHaveLength(2);
    expect(mid.incoming.get('posts/1')).toEqual(new Set(['posts/0']));
    expect(index.incoming.get('posts/1')?.size).toBe(2);
    expect(through(index, '2020')).toBe(index);
  });
  it('respects explicit deep links, invalid years and cutoff permalinks', () => {
    const read = (q: string) => locate(index, new URLSearchParams(q)).position;
    expect(read('year=2016&focus=posts/2').year).toBeUndefined();
    expect(read('year=2018&view=map').year).toBeUndefined();
    const p = read('year=2016&focus=posts/1&view=catalog');
    expect(read(publicPath(p).slice(2))).toEqual(p);
  });
});
describe('Graph private workspace v1', () => {
  it('refreshes references, keeps private text and never stores withdrawn titles', () => {
    const d = templateOf(index);
    d.nodes[0].annotation = '批注';
    d.nodes.push({ id: 'private', group: 'notes', title: '正文\n第二段', annotation: '私记' });
    const data = backupOf(d);
    expect(JSON.stringify(data)).not.toMatch(/原作|原文|https:/);
    const current = parsePublicGarden({
      nodes: [{ ...nodes[1], title: '新标题' }],
      links: [],
      trails: [],
      relations: [],
    });
    const restored = restoreArchive(data, current);
    expect(restored.nodes[0]).toMatchObject({ annotation: '批注', title: '原文不可用' });
    expect(restored.nodes[0].url).toBeFalsy();
    expect(restored.nodes[1].title).toBe('新标题');
    expect(restored.nodes.at(-1)?.title).toBe('正文\n第二段');
    expect(restored.links).toEqual(links);
  });
  it('does not upgrade imported IDs and URLs to references or allow a mixed backup node', () => {
    const imported = parseGardenData({
      nodes: [{ ...nodes[0], sourceId: 'posts/0', annotation: '伪造' }],
      links: [],
    });
    expect(imported.nodes[0].sourceId).toBeUndefined();
    expect(imported.nodes[0].annotation).toBeUndefined();
    expect(restoreArchive(backupOf(imported), index).nodes[0].sourceId).toBeUndefined();
    const full = backupOf(templateOf(index));
    for (const patch of [
      { version: 2 },
      { nodes: [{ ...full.nodes[0], title: '旧标题' }] },
      { links: [{ source: 'posts/0', target: 'missing' }] },
    ]) {
      expect(() => restoreArchive({ ...full, ...patch }, index)).toThrow();
    }
  });
});
