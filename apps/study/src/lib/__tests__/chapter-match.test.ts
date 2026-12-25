import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { matchChapter } from '../chapter-match';

describe('matchChapter', () => {
  const ci = [
    '欧阳修｜青玉案',
    '苏轼｜青玉案〔送伯固归吴中〕',
    '辛弃疾｜青玉案〔元夕〕',
    '柳永｜雨霖铃',
  ];

  it('picks the chapter whose author the note names, among poems of one tune', () => {
    expect(matchChapter('青玉案（辛弃疾）', ci)).toBe(2);
    expect(matchChapter('青玉案（苏轼）', ci)).toBe(1);
  });

  it('falls back to the first title match when the note is not an author', () => {
    expect(matchChapter('青玉案（元夕词）', ci)).toBe(0);
    expect(matchChapter('雨霖铃', ci)).toBe(3);
    expect(matchChapter('天问（节选）', ['离骚', '天问'])).toBe(1);
  });

  it('still matches characters in order, and gives up on short or unknown titles', () => {
    expect(matchChapter('长恨歌传（题长恨传）', ['枕中记', '长恨传'])).toBe(-1);
    expect(matchChapter('长恨传', ['枕中记', '长恨歌传'])).toBe(1);
    expect(matchChapter('赋', ['芜城赋'])).toBe(-1);
    expect(matchChapter('桃花源记', ci)).toBe(-1);
  });

  it('matches the chapter named by a whole segment, not a shorter title inside it', () => {
    const grammar = ['引言', '韵', '四声', '平仄', '律诗的韵', '律诗的平仄', '平水韵', '拗救'];
    expect(matchChapter('概念｜平仄', grammar)).toBe(3);
    expect(matchChapter('诗律｜律诗的平仄', grammar)).toBe(5);
    expect(matchChapter('诗律｜律诗的韵', grammar)).toBe(4);
    expect(matchChapter('概要·诗韵｜平水韵', grammar)).toBe(6);
    expect(matchChapter('概要·平仄｜拗救', grammar)).toBe(7);
    expect(matchChapter('卷一·天文', ['天文', '地舆'])).toBe(0);
    expect(matchChapter('第七出 闺塾', ['训女', '闺塾'])).toBe(1);
    expect(matchChapter('春江花月夜', ['月夜', '春望'])).toBe(-1);
  });

  it('reads the part number when every part repeats the chapter title', () => {
    const play = ['○楔子', '○第一折', '○第二折', '○第三折', '○第一折', '○第二折', '○第三折'];
    expect(matchChapter('第一本·第一折', play)).toBe(1);
    expect(matchChapter('第二本·第三折（长亭送别）', play)).toBe(6);
    expect(matchChapter('第九本·第三折', play)).toBe(3);
  });

  it('links the must-read entries of 诗词格律 and 西厢记 to their own chapters', () => {
    const titles = (book: string) =>
      JSON.parse(
        readFileSync(new URL(`../../../public/texts/${book}/index.json`, import.meta.url), 'utf8'),
      ) as string[];
    const grammar = titles('shicigelv');
    for (const [must, title] of [
      ['诗律｜律诗的平仄', '律诗的平仄'],
      ['诗律｜律诗的韵', '律诗的韵'],
      ['概要·诗韵｜平水韵', '平水韵'],
      ['概要·平仄｜拗救', '拗救'],
    ])
      expect(grammar[matchChapter(must, grammar)]).toBe(title);
    expect(matchChapter('第四本·第三折（长亭送别）', titles('xixiangji'))).toBe(18);
  });

  it('finds 辛弃疾’s 青玉案 in 宋词三百首', () => {
    const url = new URL('../../../public/texts/songci300/index.json', import.meta.url);
    const chapters = JSON.parse(readFileSync(url, 'utf8')) as string[];
    expect(chapters[matchChapter('青玉案（辛弃疾）', chapters)]).toBe('辛弃疾｜青玉案〔元夕〕');
  });
});
