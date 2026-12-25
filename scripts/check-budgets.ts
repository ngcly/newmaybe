import { readdirSync, readFileSync } from 'node:fs';
import { join, sep } from 'node:path';
import { gzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import { readWorkspaces } from './workspaces';

// Compressed JS and CSS payload budgets, independent of local network and CPU noise.
// total includes lazy chunks; chunk limits keep a single download from growing unchecked.
const budgets: Record<string, { total: number; chunk: number; css: number }> = {
  main: { total: 60, chunk: 45, css: 40 },
  graph: { total: 100, chunk: 90, css: 20 },
  lab: { total: 35, chunk: 25, css: 25 },
  ai: { total: 110, chunk: 95, css: 20 },
  studio: { total: 105, chunk: 90, css: 20 },
  study: { total: 160, chunk: 100, css: 30 },
  club: { total: 110, chunk: 70, css: 30 },
};
// Shared font stylesheet budgets (KiB gzip) published by main.
const fontSheetBudgets: Record<string, number> = {
  'fonts.css': 160,
  'fonts-study.css': 50,
};
// Largest single script (KiB gzip) a standalone featured edition may ship.
const editions: Record<string, number> = { club: 15 };
// Astro can inline entire apps. Count unique executable inline scripts too,
// without counting the same shared layout once per generated article.
function measure(files: string[]): [total: number, largest: number] {
  const scripts = new Map<string, Buffer>();
  const add = (body: Buffer) => scripts.set(createHash('sha256').update(body).digest('hex'), body);
  for (const path of files) {
    if (/\.(?:m?js)$/.test(path)) add(readFileSync(path));
    if (!path.endsWith('.html')) continue;
    for (const [, attrs, body] of readFileSync(path, 'utf8').matchAll(
      /<script\b([^>]*)>([\s\S]*?)<\/script>/gi,
    )) {
      if (/\bsrc\s*=/i.test(attrs) || !body.trim()) continue;
      const type = attrs.match(/\btype\s*=\s*["']([^"']+)["']/i)?.[1];
      if (type && !['module', 'text/javascript', 'application/javascript'].includes(type)) continue;
      add(Buffer.from(body));
    }
  }
  const sizes = [...scripts.values()].map((body) => gzipSync(body).byteLength / 1024);
  return [sizes.reduce((sum, size) => sum + size, 0), Math.max(0, ...sizes)];
}
function measureCss(files: string[]): number {
  const sheets = new Map<string, Buffer>();
  const add = (body: Buffer) => sheets.set(createHash('sha256').update(body).digest('hex'), body);
  for (const path of files) {
    if (path.endsWith('.css')) add(readFileSync(path));
  }
  return [...sheets.values()].reduce((sum, body) => sum + gzipSync(body).byteLength / 1024, 0);
}
const walk = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)],
  );
const apps = process.argv.slice(2).length
  ? process.argv.slice(2)
  : readWorkspaces()
      .filter((w) => w.dir.startsWith('apps/'))
      .map((w) => w.dir.slice(5));
for (const app of apps) {
  const budget = budgets[app];
  if (!budget) throw new Error(`Missing budget for ${app}`);
  // Normalize to POSIX so the pagefind exclusion matches on Windows too; on
  // backslash paths it silently failed and counted ~106 KiB of search UI JS.
  const files = walk(`apps/${app}/dist`)
    .map((p) => p.split(sep).join('/'))
    .filter((p) => !p.includes('/pagefind/'));
  // 一期一文 editions are standalone documents outside the React app, and every new issue brings
  // its own script. They are held to a per-script limit instead of growing the app's total.
  const edition = (path: string) =>
    editions[app] !== undefined && /\/dist\/featured[/.]/.test(path);
  const sharedFontSheet = (path: string) =>
    app === 'main' && /\/dist\/fonts\/v\d+\/[^/]+\.css$/.test(path);
  const appFiles = files.filter((path) => !edition(path) && !sharedFontSheet(path));
  const [total, largest] = measure(appFiles);
  const cssTotal = measureCss(appFiles);
  console.log(
    `${app}: JS gzip ${total.toFixed(1)} KiB total / ${largest.toFixed(1)} KiB largest · CSS gzip ${cssTotal.toFixed(1)} KiB`,
  );
  if (total > budget.total || largest > budget.chunk)
    throw new Error(`${app} exceeds JS budget (${budget.total}/${budget.chunk} KiB)`);
  if (cssTotal > budget.css) throw new Error(`${app} exceeds CSS budget (${budget.css} KiB)`);
  if (app === 'main') {
    for (const path of files.filter(sharedFontSheet)) {
      const name = path.slice(path.lastIndexOf('/') + 1);
      const limit = fontSheetBudgets[name];
      if (!limit) continue;
      const size = gzipSync(readFileSync(path)).byteLength / 1024;
      console.log(`main ${name}: CSS gzip ${size.toFixed(1)} KiB`);
      if (size > limit) throw new Error(`main ${name} exceeds CSS budget (${limit} KiB)`);
    }
  }
  if (editions[app] === undefined) continue;
  const [editionTotal, editionLargest] = measure(files.filter(edition));
  console.log(
    `${app} featured: JS gzip ${editionTotal.toFixed(1)} KiB total / ${editionLargest.toFixed(1)} KiB largest`,
  );
  if (editionLargest > editions[app])
    throw new Error(`${app} featured exceeds JS budget (${editions[app]} KiB per script)`);
}
