import { describe, expect, it } from 'vitest';
import { parseGardenData } from './graph-data';
import { findNearestNodeInDirection } from './graph-types';

const node = { id: 'notes/a', title: '想法', group: 'notes' };
describe('graph import boundary', () => {
  it('accepts valid graphs and strips simulation coordinates', () => {
    expect(parseGardenData({ nodes: [{ ...node, x: 123 }], links: [] }).nodes[0]).toEqual({
      ...node,
      url: '',
    });
  });
  it.each([
    { nodes: [node, node], links: [] },
    { nodes: [node], links: [{ source: node.id, target: 'missing' }] },
    { nodes: [{ ...node, url: 'javascript:alert(1)' }], links: [] },
    { nodes: [{ ...node, title: {} }], links: [] },
  ])('rejects invalid or unsafe imports', (data) => expect(() => parseGardenData(data)).toThrow());
  it('rejects files beyond the per-field and graph limits', () => {
    // A URL can grow after percent encoding. Imported data must still fit on restore.
    expect(() =>
      parseGardenData({
        nodes: [{ ...node, url: 'https://example.org/' + '文'.repeat(500) }],
        links: [],
      }),
    ).toThrow('链接过长');
    expect(() =>
      parseGardenData({ nodes: [{ ...node, title: '文'.repeat(100001) }], links: [] }),
    ).toThrow();
    expect(() => parseGardenData({ nodes: Array(2001).fill(node), links: [] })).toThrow('图谱过大');
    expect(() => parseGardenData({ nodes: [node], links: Array(10001).fill({}) })).toThrow(
      '图谱过大',
    );
  });
});

describe('graph keyboard navigation', () => {
  it('moves to the closest node in the requested direction and stops at the edge', () => {
    const a = { ...node, x: 10, y: 5 };
    const b = { ...node, id: 'b', x: 20, y: 5 };
    const c = { ...node, id: 'c', x: 210, y: 5 };
    expect(findNearestNodeInDirection(a, [a, b, c], 'ArrowRight')).toBe(b);
    expect(findNearestNodeInDirection(a, [a, b, c], 'ArrowLeft')).toBeNull();
  });
});
