import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { rareCharacters } from './build-rare-glyphs';
import { buildSharedFonts, fontSources } from './build-shared-fonts';

const fonts = mkdtempSync(join(tmpdir(), 'newmaybe-fonts-'));
const out = join(fonts, 'v2');
let files = 0;
let coreCss = '';
let studyCss = '';
beforeAll(() => {
  // Create a stale version directory to verify buildSharedFonts prunes it.
  mkdirSync(join(fonts, 'v0'), { recursive: true });
  files = buildSharedFonts(out, ['v1']).files;
  coreCss = readFileSync(join(out, 'fonts.css'), 'utf8');
  studyCss = readFileSync(join(out, 'fonts-study.css'), 'utf8');
});
afterAll(() => rmSync(fonts, { recursive: true, force: true }));

function expandUnicodeRange(range: string): string[] {
  const chars: string[] = [];
  for (const segment of range.split(',')) {
    const trimmed = segment.trim().replace(/^U\+/i, '');
    if (trimmed.includes('-')) {
      const [startHex, endHex] = trimmed.split('-');
      const start = parseInt(startHex, 16);
      const end = parseInt(endHex, 16);
      for (let cp = start; cp <= end; cp++) chars.push(String.fromCodePoint(cp));
    } else if (trimmed) {
      chars.push(String.fromCodePoint(parseInt(trimmed, 16)));
    }
  }
  return chars;
}

it('publishes hashed woff2 files split cleanly across core and study stylesheets', () => {
  const combined = coreCss + studyCss;
  const referenced = [...combined.matchAll(/url\(\.\/files\/([^)]+)\) format\('woff2'\)/g)].map(
    (m) => m[1],
  );

  expect(combined).not.toMatch(/\.woff\)|format\('woff'\)|fonts\.g/);
  expect(referenced.length).toBe(combined.match(/@font-face/g)?.length);
  expect(new Set(referenced).size).toBe(files);
  expect(readdirSync(join(out, 'files'))).toHaveLength(files);
  for (const name of referenced) {
    expect(name).toMatch(/^[\w-]+\.[0-9a-f]{8}\.woff2$/);
    expect(existsSync(join(out, 'files', name))).toBe(true);
  }
  for (const family of ['Noto Serif SC', 'Cormorant Garamond'])
    expect(coreCss).toContain(`font-family:'${family}'`);
  expect(coreCss).not.toContain("font-family:'Ma Shan Zheng'");
  expect(coreCss).not.toContain("font-family:'ZCOOL XiaoWei'");
  expect(coreCss).not.toContain('rare-');
  expect(studyCss).toContain("font-family:'Ma Shan Zheng'");
  expect(studyCss).toContain("font-family:'ZCOOL XiaoWei'");
  for (const weight of [300, 400, 500, 600, 700])
    expect(coreCss).toContain(`font-weight:${weight}`);
  expect(fontSources.length).toBeGreaterThan(0);
  expect(existsSync(join(fonts, 'v0'))).toBe(false);
});

it('keeps a previous version’s stylesheets published, pointing at the current files', () => {
  const previousCore = readFileSync(join(fonts, 'v1', 'fonts.css'), 'utf8');
  const previousStudy = readFileSync(join(fonts, 'v1', 'fonts-study.css'), 'utf8');
  const referenced = [
    ...(previousCore + previousStudy).matchAll(/url\(([^)]+)\) format\('woff2'\)/g),
  ].map((m) => m[1]);

  expect(readdirSync(join(fonts, 'v1')).sort()).toEqual(['fonts-study.css', 'fonts.css']);
  expect(referenced.length).toBe((coreCss + studyCss).match(/@font-face/g)?.length);
  for (const url of referenced) {
    expect(url).toMatch(/^\.\.\/v2\/files\//);
    expect(existsSync(join(fonts, 'v1', url))).toBe(true);
  }
  expect(() => buildSharedFonts(out, ['v2'])).toThrow(/PREVIOUS_FONT_VERSIONS/);
  expect(() => buildSharedFonts(out, ['../v1'])).toThrow(/PREVIOUS_FONT_VERSIONS/);
});

it('backs every rare character of the Study texts with a published face in fonts-study.css', () => {
  const rareFaces = [...studyCss.matchAll(/@font-face\{([^}]*rare-[^}]*)\}/g)];
  const covered = new Set(
    rareFaces.flatMap(([, face]) => expandUnicodeRange(face.match(/unicode-range:([^;]+)/)![1])),
  );
  expect(rareFaces.length).toBeGreaterThan(0);
  for (const [, face] of rareFaces) expect(face).toContain("font-family:'Noto Serif SC'");
  // Chrome matches a face of the exact weight only, so every Noto weight needs its own rare faces.
  for (const weight of [300, 400, 500, 600, 700])
    expect(rareFaces.some(([, face]) => face.includes(`font-weight:${weight};`))).toBe(true);
  // A failure here means the texts gained characters: run `npm run fonts:rare`.
  expect(rareCharacters().filter((ch) => !covered.has(ch))).toEqual([]);
});
