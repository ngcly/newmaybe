import { describe, it, expect } from 'vitest';
import { compileGarden, type Edition, type Source } from './build-garden';
import { emptyFilters, pairKey, parsePublicGarden, search } from './graph-index';
import { locate, follow, publicPath } from '../scripts/navigation';
import { cloneGardenData } from '../scripts/graph-types';

const ids = ['fragments/a', 'fragments/b', 'fragments/c', 'fragments/d'];
const [a, b, c, d] = ids;
const edition: Edition = {
  picks: { [b]: { title: '窗外的雨', quote: '窗外的雨把城市洗成白纸。' } },
  relations: [
    [a, b],
    [b, c],
    [b, d],
  ].map(([left, right]) => ({
    a: left,
    b: right,
    kind: '对照',
    anchors: ['雨', '雨'],
    note: '同题',
  })),
  trails: [
    {
      slug: 'rain',
      title: '雨',
      question: '何时？',
      entry: b,
      stops: [a, b, c].map((id) => ({ id, guide: '读' })),
      branch: { from: b, id: d, guide: '另一条' },
    },
  ],
};
function fragment(id: string, body: string, connections: string[] = []): Source {
  return {
    collection: 'fragments',
    id,
    body,
    data: { pubDate: new Date(2026, 5, 1), draft: false, connections },
  };
}
function samples() {
  return [
    fragment('a', '小雨', [b]),
    fragment('b', '窗外的雨把城市洗成白纸。', [a, d]),
    fragment('c', '阵雨', [b]),
    fragment('d', '大雨'),
    fragment('e', '白纸'),
  ];
}
describe('public graph', () => {
  it('projects directional declarations separately from the undirected drawing and D3 mutations', () => {
    const { data, index, warnings } = compileGarden(samples(), edition);
    expect(warnings).toEqual([]);
    expect(index.links).toHaveLength(4);
    expect(index.pairs.size).toBe(3);
    expect(index.singles.map((n) => n.id)).toEqual(['fragments/e']);
    expect(index.incoming.get(b)).toEqual(new Set([a, c]));
    expect(index.outgoing.get(b)).toEqual(new Set([a, d]));
    expect(index.works.get(b)).toMatchObject({ title: '窗外的雨', date: '2026-06-01' });
    expect(pairKey('a-b', 'c')).not.toBe(pairKey('a', 'b-c'));
    const copy = cloneGardenData(data);
    copy.nodes[0].x = 42;
    copy.links[0].source = copy.nodes[0];
    expect(data.links[0].source).toBe(a);
    expect(data.nodes[0]).not.toHaveProperty('x');
  });
  it('suspends a route on withdrawal without exposing text, IDs or editorial transitions', () => {
    const items = samples();
    items[3].data.draft = true;
    const { data, warnings } = compileGarden(items, edition);
    expect(warnings.length).toBeGreaterThan(0);
    expect(data.trails).toEqual([]);
    expect(JSON.stringify(data)).not.toMatch(/大雨|fragments\/d|另一条/);
    expect(data.relations).toHaveLength(2);
  });
  it('drops stale anchors and invalid edges, and rejects a broken public contract', () => {
    const items = samples();
    items[0].body = '晴天';
    const { data } = compileGarden(items, edition);
    expect(data.trails).toEqual([]);
    expect(() =>
      parsePublicGarden({ ...data, links: [{ source: a, target: 'hidden' }] }),
    ).toThrow();
    expect(() => parsePublicGarden({ nodes: [], links: [] })).toThrow();
    expect(() =>
      parsePublicGarden({ ...data, nodes: [{ ...data.nodes[0], url: 'javascript:alert(1)' }] }),
    ).toThrow();
  });
  it('withdraws a changed pick even when the separate comparison anchors still match', () => {
    const items = samples();
    items[1].body = '一场急雨。';
    const { data, index } = compileGarden(items, edition);
    expect(index.works.get(b)?.preview).toBe('一场急雨。');
    expect(data.trails).toEqual([]);
    expect(data.relations).toEqual([]);
    expect(JSON.stringify(data)).not.toContain('窗外的雨');
  });
  it('ranks exact titles ahead of quotes and filters independent works', () => {
    const { index } = compileGarden(samples(), edition);
    expect(search(index, { ...emptyFilters, query: '白纸' }).map((r) => r.work.id)).toEqual([
      'fragments/e',
      b,
    ]);
    expect(
      search(index, { ...emptyFilters, scope: 'single', kind: '念头', year: '2026' }),
    ).toHaveLength(1);
    expect(search(index, { ...emptyFilters, scope: 'double' })).toEqual([]);
  });
  it('resolves trail links, escaped branch destinations and unavailable works', () => {
    const { index } = compileGarden(samples(), edition);
    const read = (q: string) => locate(index, new URLSearchParams(q)).position;
    expect(read('')).toEqual({ view: 'trail', trail: 'rain', focus: b });
    expect(read('focus=' + a)).toEqual({ view: 'map', focus: a });
    const branch = read('trail=rain&focus=' + d);
    expect(read(publicPath(branch).slice(2))).toEqual(branch);
    expect(follow(index, branch, 'fragments/e').back).toEqual({ trail: 'rain', focus: b });
    expect(read('trail=rain&focus=fragments/e').view).toBe('map');
    expect(read('focus=missing').view).toBe('catalog');
    expect(read('trail=unknown&focus=' + c).focus).toBe(c);
  });
});
