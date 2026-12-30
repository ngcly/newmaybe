// Architecture fitness checks for the newmaybe monorepo.
// Turns core architectural invariants into fast, deterministic CI checks so AI-driven edits
// cannot silently erode boundaries, design tokens, file modularity, docs, or decision notes.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { basename, dirname, join, normalize, relative, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { readWorkspaces } from './workspaces';

export interface ArchIssue {
  rule: string;
  file?: string;
  message: string;
}

interface ArchCheckResult {
  issues: ArchIssue[];
  tips: string[];
  stats: {
    hexColors: number;
    fontSizes: number;
    rgbColors: number;
    borderRadii: number;
    notesCount: number;
    anchorsCount: number;
  };
}

// Ratchet baselines: counts may go DOWN, never UP. When a cleanup lowers a metric,
// tighten the number here so the improvement sticks permanently.
const STYLE_BASELINES = {
  hexColors: 0,
  fontSizes: 61,
  rgbColors: 42,
  borderRadii: 6,
} as const;

const FILE_LINE_LIMITS = {
  code: 500, // .ts, .tsx, .astro
  css: 600, // .css
} as const;

// Existing oversized files locked at their current line counts so they cannot keep growing.
// Split a file to remove it from this list or lower its ceiling.
const OVERSIZED_FILE_CEILINGS: Record<string, number> = {
  'apps/ai/src/utils/rag.ts': 501,
  'apps/club/src/App.tsx': 503,
  'apps/club/src/club.css': 1455,
  'apps/club/src/components/CommentSection.tsx': 527,
  'apps/club/src/components/author-workspace.css': 838,
  'apps/club/src/components/reader.css': 1071,
  'apps/graph/src/styles/graph.css': 609,
  'apps/main/src/components/Header.astro': 608,
  'apps/main/src/pages/about.astro': 645,
  'apps/main/src/pages/garden.astro': 595,
  'apps/main/src/styles/article.css': 1169,
  'apps/study/src/data/catalog.ts': 689,
};

// Doc size budgets keep AI rules focused and prevent context dilution.
const DOC_BUDGETS: Record<string, { maxLines: number; maxChars: number }> = {
  'AGENTS.md': { maxLines: 130, maxChars: 4800 },
  'apps/main/AGENTS.md': { maxLines: 140, maxChars: 5500 },
  'apps/club/AGENTS.md': { maxLines: 140, maxChars: 5500 },
  'apps/study/AGENTS.md': { maxLines: 140, maxChars: 5500 },
  'packages/AGENTS.md': { maxLines: 140, maxChars: 5500 },
  'docs/architecture.md': { maxLines: 140, maxChars: 5500 },
};

// Existing patch-named E2E specs; all legacy specs have been consolidated into domain files.
const LEGACY_PATCH_E2E_SPECS = new Set<string>([]);

const SKIP_DIRS = new Set([
  'node_modules',
  'dist',
  '.astro',
  '.git',
  '.wrangler',
  'playwright-report',
  'test-results',
]);

const toPosix = (p: string) => p.split(sep).join('/');

export function countLines(content: string): number {
  if (!content) return 0;
  const parts = content.split('\n');
  return content.endsWith('\n') ? parts.length - 1 : parts.length;
}

function walkFiles(dir: string, root: string): string[] {
  if (!existsSync(dir)) return [];
  const results: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (SKIP_DIRS.has(entry.name)) continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(full, root));
    } else {
      results.push(toPosix(relative(root, full)));
    }
  }
  return results;
}

interface ParsedImport {
  specifier: string;
  isTypeOnly: boolean;
}

export function extractImports(content: string): ParsedImport[] {
  const imports: ParsedImport[] = [];
  // Static ES imports & re-exports: import [type] ... from 'x' / export [type] ... from 'x'
  const staticRe = /^\s*(?:import|export)\s+(type\s+)?(?:[\s\S]*?\s+from\s+)?['"]([^'"]+)['"]/gm;
  for (const match of content.matchAll(staticRe)) {
    imports.push({ specifier: match[2], isTypeOnly: Boolean(match[1]) });
  }
  // Dynamic import('x')
  const dynamicRe = /\bimport\(\s*['"]([^'"]+)['"]\s*\)/g;
  for (const match of content.matchAll(dynamicRe)) {
    imports.push({ specifier: match[1], isTypeOnly: false });
  }
  // CSS @import 'x' / @import url('x')
  const cssRe = /@import\s+(?:url\(\s*)?['"]([^'"]+)['"]/g;
  for (const match of content.matchAll(cssRe)) {
    imports.push({ specifier: match[1], isTypeOnly: false });
  }
  return imports;
}

export function checkImportBoundaries(
  root: string,
  appFiles: string[],
  packageFiles: string[],
  appPackageNames: Map<string, string>,
): ArchIssue[] {
  const issues: ArchIssue[] = [];

  for (const relPath of [...appFiles, ...packageFiles]) {
    if (relPath.includes('.test.') || relPath.includes('/__tests__/')) continue;
    if (!/\.(?:ts|tsx|astro|js|mjs|css|html)$/.test(relPath)) continue;

    const content = readFileSync(join(root, relPath), 'utf8');
    const isApp = relPath.startsWith('apps/');
    const isPackage = relPath.startsWith('packages/');
    const currentApp = isApp ? relPath.split('/')[1] : null;

    // Forbid Google Fonts URLs in any app file or index.html
    if (isApp && /fonts\.(?:googleapis|gstatic)\.com/i.test(content)) {
      issues.push({
        rule: 'no-external-fonts',
        file: relPath,
        message: 'App files must not reference Google Fonts; use shared fonts from main.',
      });
    }

    if (relPath.endsWith('.html')) continue;

    const imports = extractImports(content);
    for (const { specifier, isTypeOnly } of imports) {
      // Forbid importing @fontsource/* in apps (main publishes shared fonts via scripts/build-shared-fonts.ts)
      if (isApp && specifier.startsWith('@fontsource/')) {
        issues.push({
          rule: 'no-app-fontsource-import',
          file: relPath,
          message: `Do not import "${specifier}" in apps/*; link shared fonts from @newmaybe/shared-styles.`,
        });
      }

      // Check cross-workspace imports by package name
      const targetAppByPkg = appPackageNames.get(specifier);
      if (targetAppByPkg) {
        if (isApp && targetAppByPkg !== currentApp) {
          issues.push({
            rule: 'no-cross-app-import',
            file: relPath,
            message: `Cross-app import "${specifier}" is forbidden; move shared code to packages/*.`,
          });
        }
        if (isPackage) {
          issues.push({
            rule: 'no-package-to-app-import',
            file: relPath,
            message: `Package file must not depend on app "${specifier}".`,
          });
        }
      }

      // Check relative path escapes across app/package boundaries
      if (specifier.startsWith('.')) {
        const resolved = toPosix(normalize(join(dirname(relPath), specifier)));
        if (isApp && resolved.startsWith('apps/')) {
          const targetApp = resolved.split('/')[1];
          if (targetApp && targetApp !== currentApp) {
            issues.push({
              rule: 'no-cross-app-import',
              file: relPath,
              message: `Relative import "${specifier}" crosses into apps/${targetApp}; share via packages/*.`,
            });
          }
        }
        if (isPackage && resolved.startsWith('apps/')) {
          issues.push({
            rule: 'no-package-to-app-import',
            file: relPath,
            message: `Package file must not import from "${resolved}".`,
          });
        }

        // Club frontend must never runtime-import server/ modules
        const isClubClient =
          relPath.startsWith('apps/club/src/components/') ||
          relPath.startsWith('apps/club/src/hooks/') ||
          relPath.startsWith('apps/club/src/lib/') ||
          relPath === 'apps/club/src/App.tsx' ||
          relPath === 'apps/club/src/AppRouter.tsx' ||
          relPath === 'apps/club/src/main.tsx';

        if (isClubClient && !isTypeOnly && resolved.startsWith('apps/club/src/server/')) {
          issues.push({
            rule: 'no-club-client-server-import',
            file: relPath,
            message: `Club client code must not runtime-import "${specifier}" (use \`import type\` if only types are needed).`,
          });
        }
      }
    }
  }

  return issues;
}

export function checkStyleRatchet(
  root: string,
  appSrcFiles: string[],
): {
  issues: ArchIssue[];
  tips: string[];
  counts: { hexColors: number; fontSizes: number; rgbColors: number; borderRadii: number };
} {
  const issues: ArchIssue[] = [];
  const tips: string[] = [];
  let hexColors = 0;
  let fontSizes = 0;
  let rgbColors = 0;
  let borderRadii = 0;

  const hexRe = /(^|[^&])#[0-9a-fA-F]{3,8}\b/gm;
  const fontSizeRe = /font-size:\s*[0-9]/g;
  const rgbRe = /rgba?\(/g;
  const radiusRe = /border-radius:\s*[1-9][0-9.]*(?:px|rem|em)\b/g;

  for (const relPath of appSrcFiles) {
    if (relPath.includes('.test.') || relPath.includes('/__tests__/')) continue;
    if (relPath === 'apps/main/src/lib/og-tokens.ts') continue;
    if (!/\.(?:ts|tsx|css|astro)$/.test(relPath)) continue;

    const content = readFileSync(join(root, relPath), 'utf8');

    const hexMatches = content.match(hexRe);
    if (hexMatches) {
      hexColors += hexMatches.length;
      if (STYLE_BASELINES.hexColors === 0) {
        issues.push({
          rule: 'no-hardcoded-hex',
          file: relPath,
          message: `Found ${hexMatches.length} hardcoded hex color(s); use @newmaybe/design-tokens CSS variables instead.`,
        });
      }
    }

    if (relPath.endsWith('.css') || relPath.endsWith('.astro')) {
      fontSizes += content.match(fontSizeRe)?.length ?? 0;
      borderRadii += content.match(radiusRe)?.length ?? 0;
    }

    if (relPath.endsWith('.css') || relPath.endsWith('.astro') || relPath.endsWith('.tsx')) {
      rgbColors += content.match(rgbRe)?.length ?? 0;
    }
  }

  const checkMetric = (name: keyof typeof STYLE_BASELINES, actual: number, hint: string) => {
    const baseline = STYLE_BASELINES[name];
    if (actual > baseline) {
      issues.push({
        rule: `style-ratchet-${name}`,
        message: `${name} increased to ${actual} (ratchet ceiling: ${baseline}). ${hint}`,
      });
    } else if (actual < baseline) {
      tips.push(`STYLE_BASELINES.${name} can be tightened from ${baseline} -> ${actual}`);
    }
  };

  if (STYLE_BASELINES.hexColors > 0) {
    checkMetric('hexColors', hexColors, 'Use @newmaybe/design-tokens variables instead of hex.');
  }
  checkMetric(
    'fontSizes',
    fontSizes,
    'Use var(--fs-*) type scale tokens instead of numeric font-size.',
  );
  checkMetric(
    'rgbColors',
    rgbColors,
    'Use semantic color tokens or color-mix() with token variables.',
  );
  checkMetric(
    'borderRadii',
    borderRadii,
    'Use var(--corner-sm|md|round) tokens instead of pixel radii.',
  );

  return { issues, tips, counts: { hexColors, fontSizes, rgbColors, borderRadii } };
}

function checkFileSizeBudgets(
  root: string,
  srcFiles: string[],
): { issues: ArchIssue[]; tips: string[] } {
  const issues: ArchIssue[] = [];
  const tips: string[] = [];

  for (const relPath of srcFiles) {
    if (relPath.includes('.test.') || relPath.includes('/__tests__/')) continue;
    const isCss = relPath.endsWith('.css');
    const isCode = /\.(?:ts|tsx|astro)$/.test(relPath);
    if (!isCss && !isCode) continue;

    const lines = countLines(readFileSync(join(root, relPath), 'utf8'));
    const defaultLimit = isCss ? FILE_LINE_LIMITS.css : FILE_LINE_LIMITS.code;
    const ceiling = OVERSIZED_FILE_CEILINGS[relPath] ?? defaultLimit;

    if (lines > ceiling) {
      issues.push({
        rule: 'file-size-budget',
        file: relPath,
        message: `${lines} lines exceeds limit of ${ceiling}. Split into smaller focused modules rather than growing this file.`,
      });
    } else if (relPath in OVERSIZED_FILE_CEILINGS) {
      if (lines <= defaultLimit) {
        tips.push(
          `${relPath} (${lines} lines) is now within default limit (${defaultLimit}) and can be removed from OVERSIZED_FILE_CEILINGS`,
        );
      } else if (lines < ceiling - 20) {
        tips.push(
          `OVERSIZED_FILE_CEILINGS['${relPath}'] can be tightened from ${ceiling} -> ${lines}`,
        );
      }
    }
  }

  for (const listed of Object.keys(OVERSIZED_FILE_CEILINGS)) {
    if (!existsSync(join(root, listed))) {
      tips.push(`Removed file ${listed} can be deleted from OVERSIZED_FILE_CEILINGS`);
    }
  }

  return { issues, tips };
}

export function checkNoteFormat(relPath: string, content: string): ArchIssue[] {
  const issues: ArchIssue[] = [];
  const required = ['## Problem', '## Decision', '## Alternatives considered', '## Consequences'];
  for (const heading of required) {
    if (!content.includes(heading)) {
      issues.push({
        rule: 'note-required-sections',
        file: relPath,
        message: `Implemented note is missing required heading "${heading}".`,
      });
    }
  }
  if (/^##\s+(?:Proposal|Plan|计划)\b/im.test(content)) {
    issues.push({
      rule: 'note-no-proposal-heading',
      file: relPath,
      message: 'Implemented note must record settled facts, not "## Proposal" / "## Plan".',
    });
  }
  return issues;
}

export function checkDocsAndNotes(
  root: string,
  allCodeFiles: string[],
): { issues: ArchIssue[]; notesCount: number; anchorsCount: number } {
  const issues: ArchIssue[] = [];
  const rootPkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as {
    scripts?: Record<string, string>;
  };
  const validScripts = new Set(Object.keys(rootPkg.scripts ?? {}));

  // 1. Check guide imports, budgets, scripts and referenced repo paths.
  // Note: see .agents/notes/implemented/2026-12-30-agent-instructions.md
  for (const [docPath, budget] of Object.entries(DOC_BUDGETS)) {
    const isGuide = basename(docPath) === 'AGENTS.md';
    if (isGuide) {
      const wrapper = toPosix(join(dirname(docPath), 'CLAUDE.md'));
      const wrapperPath = join(root, wrapper);
      if (!existsSync(wrapperPath)) {
        issues.push({
          rule: 'doc-missing',
          file: wrapper,
          message: `Create ${wrapper} with the single line "@AGENTS.md".`,
        });
      } else if (!/^@AGENTS\.md(?:\r?\n)?$/.test(readFileSync(wrapperPath, 'utf8'))) {
        issues.push({
          rule: 'doc-invalid-import',
          file: wrapper,
          message: `Keep only "@AGENTS.md" in ${wrapper}. Edit instructions in ${docPath}.`,
        });
      }
    }

    const absPath = join(root, docPath);
    if (!existsSync(absPath)) {
      issues.push({
        rule: 'doc-missing',
        file: docPath,
        message: `Expected layered rule file ${docPath} is missing.`,
      });
      continue;
    }

    const content = readFileSync(absPath, 'utf8');
    if (
      isGuide &&
      (!content.trim() || /^@(?:\.\/)?CLAUDE\.md\s*$|\]\((?:\.\/)?CLAUDE\.md\)/m.test(content))
    ) {
      issues.push({
        rule: 'doc-invalid-guide',
        file: docPath,
        message: `Write the instructions in ${docPath}. Redirecting to CLAUDE.md creates a loop.`,
      });
    }
    const lines = countLines(content);
    const chars = content.length;
    if (lines > budget.maxLines || chars > budget.maxChars) {
      issues.push({
        rule: 'doc-budget',
        file: docPath,
        message: `${docPath} is ${lines} lines / ${chars} chars (budget: <= ${budget.maxLines} lines and <= ${budget.maxChars} chars). Trim repetition or push details down to sub-app docs/notes.`,
      });
    }

    // Verify `npm run <script>` references exist in root package.json (skip `-w` workspace runs and `<placeholder>` examples)
    const scriptRe = /\bnpm run ([a-zA-Z0-9:_-]+)(?![a-zA-Z0-9:_<-])(?!\s+-w\b)/g;
    for (const match of content.matchAll(scriptRe)) {
      const scriptName = match[1];
      if (!validScripts.has(scriptName)) {
        issues.push({
          rule: 'doc-invalid-script',
          file: docPath,
          message: `References "npm run ${scriptName}", which does not exist in root package.json.`,
        });
      }
    }

    // Verify backticked repo-relative paths exist on disk (skip patterns with placeholders/globs)
    const pathRe = /`((?:apps|packages|scripts|e2e|docs|\.agents)\/[A-Za-z0-9_./-]+)`/g;
    for (const match of content.matchAll(pathRe)) {
      const candidate = match[1].replace(/\/$/, '');
      if (/[*<>[\]:{}]/.test(candidate)) continue;
      if (!existsSync(join(root, candidate))) {
        issues.push({
          rule: 'doc-stale-path',
          file: docPath,
          message: `References path "${candidate}", which does not exist on disk.`,
        });
      }
    }
  }

  // 2. Check .agents/notes structure & format
  if (existsSync(join(root, '.agents/notes/INDEX.md'))) {
    issues.push({
      rule: 'notes-no-index',
      file: '.agents/notes/INDEX.md',
      message:
        'Do not maintain a central INDEX.md; note lifecycle is expressed by folder (implemented/ vs archived/).',
    });
  }

  const implementedDir = join(root, '.agents/notes/implemented');
  let notesCount = 0;
  if (existsSync(implementedDir)) {
    const noteFiles = walkFiles(implementedDir, root).filter((p) => p.endsWith('.md'));
    notesCount = noteFiles.length;
    for (const notePath of noteFiles) {
      const content = readFileSync(join(root, notePath), 'utf8');
      issues.push(...checkNoteFormat(notePath, content));
    }
  }

  // 3. Check code anchor comments pointing to .agents/notes/...
  const anchorRe = /\.agents\/notes\/(?:implemented|archived)\/[A-Za-z0-9_./-]+\.md/g;
  let anchorsCount = 0;
  for (const relPath of allCodeFiles) {
    if (!/\.(?:ts|tsx|astro|js|mjs|css)$/.test(relPath)) continue;
    if (relPath === 'scripts/check-arch.test.ts') continue;
    const content = readFileSync(join(root, relPath), 'utf8');
    for (const match of content.matchAll(anchorRe)) {
      anchorsCount += 1;
      const target = match[0];
      if (!existsSync(join(root, target))) {
        issues.push({
          rule: 'broken-note-anchor',
          file: relPath,
          message: `Code anchor references "${target}", which does not exist.`,
        });
      }
    }
  }

  return { issues, notesCount, anchorsCount };
}

function checkArchitectureDocSync(
  root: string,
  workspaces: ReturnType<typeof readWorkspaces>,
): ArchIssue[] {
  const docPath = 'docs/architecture.md';
  const absPath = join(root, docPath);
  if (!existsSync(absPath)) return [];
  const content = readFileSync(absPath, 'utf8');
  const issues: ArchIssue[] = [];
  for (const w of workspaces) {
    const token = w.dir.startsWith('apps/') ? w.dir : w.name;
    if (!content.includes(token)) {
      issues.push({
        rule: 'architecture-doc-sync',
        file: docPath,
        message: `Workspace "${token}" is missing from ${docPath}; update the architecture map to prevent drift.`,
      });
    }
  }
  return issues;
}

function checkEdgeHeaders(root: string, appDirs: string[]): ArchIssue[] {
  const issues: ArchIssue[] = [];
  for (const appDir of appDirs) {
    const relPath = `${appDir}/public/_headers`;
    const absPath = join(root, relPath);
    if (!existsSync(absPath)) {
      issues.push({
        rule: 'edge-security-headers',
        file: relPath,
        message: `Missing ${relPath}; every app must define baseline edge security and cache headers.`,
      });
      continue;
    }
    const content = readFileSync(absPath, 'utf8');
    for (const required of [
      'X-Content-Type-Options: nosniff',
      'Referrer-Policy:',
      'X-Frame-Options: DENY',
    ]) {
      if (!content.includes(required)) {
        issues.push({
          rule: 'edge-security-headers',
          file: relPath,
          message: `${relPath} is missing required security header "${required}".`,
        });
      }
    }
  }
  return issues;
}

function checkTestHygiene(root: string): { issues: ArchIssue[]; tips: string[] } {
  const issues: ArchIssue[] = [];
  const tips: string[] = [];
  const e2eFiles = walkFiles(join(root, 'e2e'), root).filter((p) => p.endsWith('.spec.ts'));

  for (const relPath of e2eFiles) {
    const base = relPath.slice(4);
    if (/(?:audit|review|fix|regression)/i.test(base) && !LEGACY_PATCH_E2E_SPECS.has(relPath)) {
      issues.push({
        rule: 'e2e-domain-naming',
        file: relPath,
        message:
          'Do not create patch/review-named E2E specs; add regressions to the matching domain spec file.',
      });
    }
  }

  for (const legacy of LEGACY_PATCH_E2E_SPECS) {
    if (!existsSync(join(root, legacy))) {
      tips.push(
        `Consolidated legacy E2E spec ${legacy} can be removed from LEGACY_PATCH_E2E_SPECS`,
      );
    }
  }

  return { issues, tips };
}

function runArchCheck(root: string): ArchCheckResult {
  const workspaces = readWorkspaces();
  const appPackageNames = new Map<string, string>();
  for (const w of workspaces) {
    if (w.dir.startsWith('apps/')) {
      appPackageNames.set(w.name, w.dir.slice(5));
    }
  }

  const allAppFiles = walkFiles(join(root, 'apps'), root);
  const allPackageFiles = walkFiles(join(root, 'packages'), root);
  const allScriptFiles = walkFiles(join(root, 'scripts'), root);

  const appSrcFiles = allAppFiles.filter((p) => /^apps\/[^/]+\/src\//.test(p));
  const appBoundaryFiles = allAppFiles.filter(
    (p) => /^apps\/[^/]+\/src\//.test(p) || /^apps\/[^/]+\/index\.html$/.test(p),
  );
  const packageSrcFiles = allPackageFiles.filter((p) => /^packages\/[^/]+\/src\//.test(p));

  const appDirs = workspaces.filter((w) => w.dir.startsWith('apps/')).map((w) => w.dir);
  const boundaryIssues = checkImportBoundaries(
    root,
    appBoundaryFiles,
    packageSrcFiles,
    appPackageNames,
  );
  const style = checkStyleRatchet(root, appSrcFiles);
  const fileSizes = checkFileSizeBudgets(root, [...appSrcFiles, ...packageSrcFiles]);
  const docs = checkDocsAndNotes(root, [...appSrcFiles, ...packageSrcFiles, ...allScriptFiles]);
  const archDocSync = checkArchitectureDocSync(root, workspaces);
  const headersIssues = checkEdgeHeaders(root, appDirs);
  const tests = checkTestHygiene(root);

  return {
    issues: [
      ...boundaryIssues,
      ...style.issues,
      ...fileSizes.issues,
      ...docs.issues,
      ...archDocSync,
      ...headersIssues,
      ...tests.issues,
    ],
    tips: [...style.tips, ...fileSizes.tips, ...tests.tips],
    stats: {
      ...style.counts,
      notesCount: docs.notesCount,
      anchorsCount: docs.anchorsCount,
    },
  };
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isMain) {
  const root = join(dirname(fileURLToPath(import.meta.url)), '..');
  const result = runArchCheck(root);

  console.log(
    `arch: hex=${result.stats.hexColors}/${STYLE_BASELINES.hexColors}` +
      ` · fontSize=${result.stats.fontSizes}/${STYLE_BASELINES.fontSizes}` +
      ` · rgb=${result.stats.rgbColors}/${STYLE_BASELINES.rgbColors}` +
      ` · radius=${result.stats.borderRadii}/${STYLE_BASELINES.borderRadii}` +
      ` · notes=${result.stats.notesCount} · anchors=${result.stats.anchorsCount}`,
  );

  for (const tip of result.tips) {
    console.log(`tip: ${tip}`);
  }

  if (result.issues.length > 0) {
    console.error(`\nArchitecture check failed with ${result.issues.length} issue(s):`);
    for (const issue of result.issues) {
      const loc = issue.file ? `${issue.file}: ` : '';
      console.error(`  [${issue.rule}] ${loc}${issue.message}`);
    }
    process.exit(1);
  }
}
