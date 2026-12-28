# packages/ — Shared Monorepo Packages

All cross-app code lives here and must expose explicit entrypoints via `package.json` `exports`. Packages never import from `apps/*`.

## `@newmaybe/content`

Shared Markdown content database and Zod schemas consumed by Astro and React apps.
- **Collections**:
  - `packages/content/posts/` — `title, description, pubDate, category, readingTime, weight, draft, watermark?, connections`
  - `packages/content/fragments/` — `pubDate, mood?, location?, draft, connections`
  - `packages/content/excerpts/` — `author, source?, pubDate, tags, comment?, draft, connections`
  - `packages/content/notes/` — `title, pubDate, stage (sprout|bud|evergreen), tags, connections, draft`
  - `packages/content/memories/` — `title, pubDate, category, connections, version, draft`
- **`connections`**: `string[]` in `"collection/slug"` format (e.g. `"notes/my-note"`), resolved at build time.
- **`packages/content/src/schemas.ts`**: Canonical Zod schemas. Watch YAML `null` vs `undefined` — `.optional()` rejects `null`.
- **`packages/content/src/utils.ts`**: `resolveSubdomain(url, isDev)` maps production subdomains to localhost ports in dev.

## `@newmaybe/design-tokens`

Single source of truth for CSS + TypeScript tokens and pre-paint theme bootstrap. Keep zero runtime dependencies.
- Edit `packages/design-tokens/src/index.ts` and `packages/design-tokens/src/browser-theme-core.ts`, then run `npm run tokens:build`.
- Never hand-edit generated CSS (`packages/design-tokens/tokens.css`, `packages/design-tokens/study.css`), generated pre-paint blocks in React `index.html`, or `packages/design-tokens/src/theme-bootstrap.ts`. `npm run tokens:check` detects drift.
- Key tokens: `--paper`, `--paper-deep`, `--ink`, `--ink-soft`, `--ink-faint`, `--ochre`, `--ochre-deep`, `--line`, `--watermark-opacity`, `--serif-cn`, `--serif-kai`, `--serif-en`, `--fs-xs`…`--fs-2xl`, `--fs-headline`, `--fs-title`, `--fs-display`, `--corner-sm`, `--corner-md`, `--corner-round`.
- React theme controls subscribe via `subscribeTheme` / `getCurrentTheme` from `@newmaybe/design-tokens/browser-theme`.

## `@newmaybe/shared-styles`

Compatibility token imports, shared font links, and sub-app brand wordmarks.
- `packages/shared-styles/tokens.css` — imported at the top of every app's entry stylesheet (before Tailwind in React apps).
- `packages/shared-styles/brand.css` — `.nm-brand` (seal + `newmaybe.<sub>` + Chinese name; `.nm-brand--stacked` in sidebars). Main site keeps the plain `newmaybe.` wordmark.
- `packages/shared-styles/FontStylesheet.astro` & `@newmaybe/shared-styles/fonts` (`sharedFonts()` Vite plugin) — link `https://newmaybe.com/fonts/<FONT_VERSION>/fonts.css` (and `fonts-study.css` for Study).
- `packages/shared-styles/rare-glyphs/` — committed rare CJK subsets for Study; rebuild with `npm run fonts:rare`.

## `@newmaybe/ai-client`

Shared zero-dependency AI transport helpers used by `ai`, `studio`, and `study`.

## `@newmaybe/ui`

Shared React 19 UI primitives (`@newmaybe/ui/ErrorBoundary`) used across the React sub-apps (`ai`, `club`, `studio`, `study`). Keep it minimal — extract only components genuinely duplicated across 3+ apps.

## Local Checks

```bash
npm run tokens:check && npm run typecheck:packages && npm test
```
