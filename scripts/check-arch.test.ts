import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  checkDocsAndNotes,
  checkImportBoundaries,
  checkNoteFormat,
  checkStyleRatchet,
  countLines,
  extractImports,
} from './check-arch';

const tempDirs: string[] = [];

function createTempRepo(): string {
  const dir = mkdtempSync(join(tmpdir(), 'newmaybe-arch-'));
  tempDirs.push(dir);
  return dir;
}

function writeRel(root: string, rel: string, content: string): void {
  const full = join(root, rel);
  mkdirSync(join(full, '..'), { recursive: true });
  writeFileSync(full, content, 'utf8');
}

afterEach(() => {
  while (tempDirs.length > 0) {
    rmSync(tempDirs.pop()!, { recursive: true, force: true });
  }
});

describe('check-arch helpers', () => {
  it('counts lines consistently with wc -l', () => {
    expect(countLines('')).toBe(0);
    expect(countLines('a\nb\n')).toBe(2);
    expect(countLines('a\nb')).toBe(2);
  });

  it('distinguishes runtime imports from type-only imports', () => {
    const parsed = extractImports(`
      import type { Foo } from './server/rows';
      import { bar } from './server/auth';
      import '@fontsource/noto-serif-sc/400.css';
      const x = import('./lazy');
    `);
    expect(parsed).toEqual([
      { specifier: './server/rows', isTypeOnly: true },
      { specifier: './server/auth', isTypeOnly: false },
      { specifier: '@fontsource/noto-serif-sc/400.css', isTypeOnly: false },
      { specifier: './lazy', isTypeOnly: false },
    ]);
  });

  it('catches cross-app, club client->server, and fontsource boundary violations', () => {
    const root = createTempRepo();
    writeRel(
      root,
      'apps/club/src/components/Bad.tsx',
      `import { authRoute } from '../server/auth';\nimport type { RawRow } from '../server/rows';\n`,
    );
    writeRel(
      root,
      'apps/ai/src/main.ts',
      `import something from '../../studio/src/foo';\nimport '@fontsource/noto-serif-sc/400.css';\n`,
    );
    writeRel(
      root,
      'apps/study/index.html',
      `<link href="https://fonts.googleapis.com/css2?family=Inter" />`,
    );
    writeRel(root, 'packages/content/src/bad.ts', `import x from '../../../apps/main/src/config';`);

    const issues = checkImportBoundaries(
      root,
      ['apps/club/src/components/Bad.tsx', 'apps/ai/src/main.ts', 'apps/study/index.html'],
      ['packages/content/src/bad.ts'],
      new Map([['studio-domain', 'studio']]),
    );

    const rules = issues.map((i) => i.rule).sort();
    expect(rules).toEqual([
      'no-app-fontsource-import',
      'no-club-client-server-import',
      'no-cross-app-import',
      'no-external-fonts',
      'no-package-to-app-import',
    ]);
  });

  it('rejects hardcoded hex colors while ignoring HTML entities', () => {
    const root = createTempRepo();
    writeRel(root, 'apps/main/src/ok.ts', `const q = '&#039;';`);
    writeRel(root, 'apps/main/src/bad.css', `.a { color: #ff00aa; }`);

    const res = checkStyleRatchet(root, ['apps/main/src/ok.ts', 'apps/main/src/bad.css']);
    expect(res.counts.hexColors).toBe(1);
    expect(res.issues.some((i) => i.rule === 'no-hardcoded-hex')).toBe(true);
  });

  it('validates implemented note structure and forbids proposal headings', () => {
    const good = `
# Note
## Problem
x
## Decision
y
## Alternatives considered
z
## Consequences
w
`;
    expect(checkNoteFormat('.agents/notes/implemented/ok.md', good)).toEqual([]);

    const bad = `
# Note
## Problem
x
## Proposal
y
`;
    const issues = checkNoteFormat('.agents/notes/implemented/bad.md', bad);
    expect(issues.some((i) => i.rule === 'note-required-sections')).toBe(true);
    expect(issues.some((i) => i.rule === 'note-no-proposal-heading')).toBe(true);
  });

  it('catches stale scripts, missing paths, INDEX.md, and broken code anchors', () => {
    const root = createTempRepo();
    writeRel(root, 'package.json', JSON.stringify({ scripts: { lint: 'eslint .' } }));
    writeRel(root, 'CLAUDE.md', 'Run `npm run ghost-script` and inspect `apps/missing/file.ts`.\n');
    writeRel(root, 'apps/main/CLAUDE.md', '# main\n');
    writeRel(root, 'apps/club/CLAUDE.md', '# club\n');
    writeRel(root, 'apps/study/CLAUDE.md', '# study\n');
    writeRel(root, 'packages/CLAUDE.md', '# packages\n');
    writeRel(root, 'docs/architecture.md', '# arch\n');
    writeRel(root, '.agents/notes/INDEX.md', '# Forbidden\n');
    writeRel(root, 'apps/main/src/app.ts', '// Note: .agents/notes/implemented/missing.md\n');

    const { issues } = checkDocsAndNotes(root, ['apps/main/src/app.ts']);
    const rules = new Set(issues.map((i) => i.rule));
    expect(rules.has('doc-invalid-script')).toBe(true);
    expect(rules.has('doc-stale-path')).toBe(true);
    expect(rules.has('notes-no-index')).toBe(true);
    expect(rules.has('broken-note-anchor')).toBe(true);
  });
});
