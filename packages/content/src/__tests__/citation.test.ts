import { describe, it, expect } from 'vitest';
import { parseCitation } from '../citation';
const citation = {
  version: 1,
  title: '雨',
  source: '《金瓶梅》',
  author: '兰陵笑笑生',
  url: 'https://newmaybe.com/excerpts/#250701-rain',
  date: '2025-07-01',
};
describe('Studio citation in the transfer fragment', () => {
  it('accepts a standalone source link and excludes non-contract fields', () => {
    expect(parseCitation(JSON.stringify({ ...citation, annotation: 'private' }))).toEqual(citation);
    expect(parseCitation(null)).toBeUndefined();
    expect(parseCitation('invalid')).toBeUndefined();
  });
  it.each([
    { version: 2 },
    { author: null },
    { url: 'javascript:alert(0)' },
    { url: 'https://newmaybe.com.example.org/writing/x/' },
    { url: 'https://user@newmaybe.com/excerpts/' },
    { url: 'https://newmaybe.com/excerpts/?draft=x' },
  ])('rejects malformed or untrusted metadata', (bad) => {
    expect(parseCitation(JSON.stringify({ ...citation, ...bad }))).toBeUndefined();
  });
});
