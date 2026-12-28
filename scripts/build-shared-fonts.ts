// Note: see .agents/notes/implemented/2026-12-28-shared-fonts-on-main.md
// Builds the font bundle every newmaybe site links to (https://newmaybe.com/fonts/<version>/fonts.css)
// into apps/main/public, so the main site publishes it. Runs before the main site's dev and build.
// Chinese faces use Fontsource's per-character slices: a page downloads only the slices it renders.
// Rare characters of the Study texts that those slices lack come from the committed faces in
// packages/shared-styles/rare-glyphs (see scripts/build-rare-glyphs.ts).
// Only woff2 is published. File names carry a content hash so they can be cached forever.
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { FONT_VERSION, PREVIOUS_FONT_VERSIONS } from '../packages/shared-styles/fonts.js';
import type { RareGlyphManifest } from './build-rare-glyphs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
// Resolve from the main site, which declares the Fontsource packages it publishes.
const fontPackages = createRequire(join(root, 'apps/main/package.json'));

const NOTO_WEIGHTS = [300, 400, 500, 600, 700];

// Core fonts linked by all 7 sites.
export const coreFontSources = [
  ...NOTO_WEIGHTS.map((weight) => `@fontsource/noto-serif-sc/${weight}.css`),
  '@fontsource/cormorant-garamond/latin-400.css',
  '@fontsource/cormorant-garamond/latin-400-italic.css',
  '@fontsource/cormorant-garamond/latin-600.css',
];

// Study-only artistic & calligraphy fonts; rare-glyph faces are also emitted into fonts-study.css
// so the other 6 sites do not block first paint parsing Study-only @font-face rules.
export const studyFontSources = [
  '@fontsource/ma-shan-zheng/400.css',
  '@fontsource/zcool-xiaowei/400.css',
];

export const fontSources = [...coreFontSources, ...studyFontSources];

const RARE_GLYPHS_DIR = join(root, 'packages/shared-styles/rare-glyphs');

const SOURCE =
  /url\(\.\/files\/([\w-]+)\.woff2\) format\('woff2'\)(?:, url\(\.\/files\/[\w-]+\.woff\) format\('woff'\))?/g;

const hashedName = (name: string, data: Buffer) =>
  `${name}.${createHash('sha256').update(data).digest('hex').slice(0, 8)}.woff2`;

function formatUnicodeRange(chars: string): string {
  const points = [...new Set([...chars].map((ch) => ch.codePointAt(0)!))].sort((a, b) => a - b);
  const ranges: string[] = [];
  for (let i = 0; i < points.length;) {
    const start = points[i];
    let end = start;
    while (i + 1 < points.length && points[i + 1] === end + 1) {
      i += 1;
      end = points[i];
    }
    ranges.push(
      start === end ? `U+${start.toString(16)}` : `U+${start.toString(16)}-${end.toString(16)}`,
    );
    i += 1;
  }
  return ranges.join(',');
}

function minifyFontCss(css: string): string {
  return css
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\s*\n\s*/g, '')
    .replace(/\s*([{}:;,])\s*/g, '$1')
    .replace(/;}/g, '}');
}

// Group @font-face blocks that share an identical unicode-range so gzip/brotli back-references
// deduplicate repeated CJK slice tables across weights and families without changing CSS semantics.
function groupFacesByUnicodeRange(css: string): string {
  const faces = css.match(/@font-face\{[^}]+\}/g);
  if (!faces || faces.join('') !== css) return css;
  const groups = new Map<string, string[]>();
  for (const face of faces) {
    const key = face.match(/unicode-range:([^;}]+)/)?.[1] ?? '';
    const bucket = groups.get(key);
    if (bucket) bucket.push(face);
    else groups.set(key, [face]);
  }
  return [...groups.values()].flat().join('');
}

// The rare faces join the Noto Serif SC family: unicode-range sends only their characters to them.
// Each file is declared once per NOTO_WEIGHTS entry, since Chrome leaves a `300 700` range face out when
// the family has a face of exactly the wanted weight. The browser downloads the shared file once.
function rareGlyphFaces(files: Map<string, Buffer>): string {
  const manifest: RareGlyphManifest = JSON.parse(
    readFileSync(join(RARE_GLYPHS_DIR, 'manifest.json'), 'utf8'),
  );
  return manifest.faces
    .flatMap(({ file, chars }) => {
      const data = readFileSync(join(RARE_GLYPHS_DIR, file));
      const hashed = hashedName(`rare-${basename(file, '.woff2')}`, data);
      files.set(hashed, data);
      const range = formatUnicodeRange(chars);
      return NOTO_WEIGHTS.map(
        (weight) =>
          `@font-face{font-family:'Noto Serif SC';font-style:normal;font-display:swap;font-weight:${weight};src:url(./files/${hashed}) format('woff2');unicode-range:${range}}`,
      );
    })
    .join('');
}

function compileSources(sources: readonly string[], files: Map<string, Buffer>): string {
  return sources
    .map((source) => {
      const path = fontPackages.resolve(source);
      const rewritten = readFileSync(path, 'utf8').replace(SOURCE, (_, name: string) => {
        const data = readFileSync(join(dirname(path), 'files', `${name}.woff2`));
        const hashed = hashedName(name, data);
        files.set(hashed, data);
        return `url(./files/${hashed}) format('woff2')`;
      });
      // Any source left without a content hash means Fontsource changed its CSS format.
      if (/files\/[\w-]+\.woff2?\)/.test(rewritten)) throw Error(`无法解析字体文件：${source}`);
      return minifyFontCss(rewritten);
    })
    .join('');
}

export function buildSharedFonts(
  outDir = join(root, 'apps/main/public/fonts', FONT_VERSION),
  previousVersions: readonly string[] = PREVIOUS_FONT_VERSIONS,
) {
  const version = basename(outDir);
  for (const previous of previousVersions)
    if (!/^v\d+$/.test(previous) || previous === version)
      throw Error(`PREVIOUS_FONT_VERSIONS 应为当前版本以外的版本号（如 v1）：${previous}`);
  const files = new Map<string, Buffer>();
  const coreCss = groupFacesByUnicodeRange(compileSources(coreFontSources, files));
  const studyCss = groupFacesByUnicodeRange(
    compileSources(studyFontSources, files) + rareGlyphFaces(files),
  );

  // Prune stale version directories left over after emptying PREVIOUS_FONT_VERSIONS.
  const parentDir = dirname(outDir);
  const keepVersions = new Set([version, ...previousVersions]);
  if (existsSync(parentDir)) {
    for (const entry of readdirSync(parentDir, { withFileTypes: true })) {
      if (entry.isDirectory() && /^v\d+$/.test(entry.name) && !keepVersions.has(entry.name)) {
        rmSync(join(parentDir, entry.name), { recursive: true, force: true });
      }
    }
  }

  rmSync(outDir, { recursive: true, force: true });
  mkdirSync(join(outDir, 'files'), { recursive: true });
  for (const [name, data] of files) writeFileSync(join(outDir, 'files', name), data);
  const banner = (name: string) =>
    `/* newmaybe 全站共用字体 ${name} · 由 scripts/build-shared-fonts.ts 生成，勿手改 */\n`;
  writeFileSync(join(outDir, 'fonts.css'), banner(version) + coreCss);
  writeFileSync(join(outDir, 'fonts-study.css'), banner(`${version} study`) + studyCss);
  // Sites that are not redeployed yet still link a previous version. Its directory is generated too
  // (and gitignored), so keep those stylesheets published, pointing at the current files.
  for (const previous of previousVersions) {
    const dir = join(parentDir, previous);
    rmSync(dir, { recursive: true, force: true });
    mkdirSync(dir, { recursive: true });
    writeFileSync(
      join(dir, 'fonts.css'),
      banner(`${previous} → ${version}`) +
        coreCss.replaceAll('url(./files/', `url(../${version}/files/`),
    );
    writeFileSync(
      join(dir, 'fonts-study.css'),
      banner(`${previous} → ${version} study`) +
        studyCss.replaceAll('url(./files/', `url(../${version}/files/`),
    );
  }
  return {
    outDir,
    files: files.size,
    bytes: [...files.values()].reduce((s, d) => s + d.length, 0),
  };
}

if (process.argv[1] && basename(process.argv[1]) === basename(fileURLToPath(import.meta.url))) {
  const { outDir, files, bytes } = buildSharedFonts();
  console.log(`shared fonts: ${files} files, ${(bytes / 1048576).toFixed(1)} MiB → ${outDir}`);
}
