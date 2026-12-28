# apps/main — Main Site (`newmaybe.com`)

Astro 7 pure SSG editorial blog using **pure Vanilla CSS** (no Tailwind or CSS framework). Dev port: `4321` (`npm run dev:main`).

## Key Structure

- `apps/main/src/config.ts` — `SITE` metadata, `NAV` header items, `resolveSubdomain()`.
- `apps/main/src/content.config.ts` — Astro 7 Content Layer `glob` loader pointing at `packages/content/` (never `src/content/`).
- `apps/main/src/styles/global.css` — imports `@newmaybe/shared-styles/tokens.css`, layout vars, typography.
- `apps/main/src/layouts/Base.astro` — `<head>`, SEO/OG/RSS tags, fixed header, mobile drawer, footer, theme chrome.
- `apps/main/src/lib/posts.ts` — `sortPostsForDisplay()` (`weight DESC`, then `pubDate DESC`).
- `apps/main/src/lib/connections.ts` — `resolveConnections()`, `ResolvedConnection` union, `connUrl()`, `connTitle()`, `COLL_LABEL`.
- `apps/main/src/lib/og-tokens.ts` — JS color constants derived from `@newmaybe/design-tokens` for satori.
- `apps/main/src/pages/og/[slug].png.ts` — Build-time 1200×630 OG PNGs (satori + sharp, lazy cached font buffers).
- `apps/main/src/pages/all-content.json.ts` — JSON corpus consumed by `apps/ai` RAG.
- `apps/main/src/pages/rss.xml.ts` — Chronological posts RSS (`pubDate DESC`).

## Architectural Rules

- **Sorting & drafts**: Always sort display lists via `sortPostsForDisplay()` (keep RSS chronological) and filter drafts with `({ data }) => !data.draft` on every public page.
- **Connections typing**: Never use `as any` in the connections layer; import `ResolvedConnection` and helpers from `apps/main/src/lib/connections.ts` instead of redefining them in pages.
- **View Transitions**: Re-bind DOM listeners on `astro:page-load` and clean up on `astro:before-swap`. Theme sync runs in `astro:before-swap` to prevent dark-mode flash.
- **Styling & typography**: Pure Vanilla CSS with token variables only; responsive breakpoint `680px`; never italicize Chinese text (use `--serif-kai` for annotations); never use emoji in UI chrome (use `Icon.astro`).
- **Poetry layout** (`apps/main/src/pages/writing/[slug].astro`): `category: 诗歌` enables centered lines, optional single-character `watermark`, and horizontal / `vertical-rl` toggle persisted in `localStorage`.
- **Shared fonts publisher**: `predev` and `prebuild` run `scripts/build-shared-fonts.ts` into gitignored `apps/main/public/fonts/<version>/`. See `.agents/notes/implemented/2026-12-28-shared-fonts-on-main.md`.
- **Search**: `npm run build:main` runs `astro build && pagefind --site dist`.
- **SEO & URLs**: Pass `image` for per-post OG PNG and `article={true}` for `og:type=article` in `Base.astro`. `trailingSlash: 'always'` is enforced — all internal links must end with `/` (e.g. `/writing/`, `/about/`), and legacy URL redirects belong in `apps/main/public/_redirects` (HTTP 301), never SSG `Astro.redirect()`.

## Content Frontmatter Reference (Posts)

Create via `npm run new post`; validate via `npm run audit` (±30% `readingTime` check).
Required/key fields: `title`, `description` (10–80 chars), `pubDate`, `category` (`随笔 | 诗歌 | 散文 | 观察 | 故事 | 小说`), `readingTime`, `weight`, `draft`, optional `watermark` (poetry single char), optional `connections` (`["notes/slug", "posts/slug"]`).

## Local Checks

```bash
npm run typecheck -w apps/main && npm run build:main && npm run budget -- main
```
