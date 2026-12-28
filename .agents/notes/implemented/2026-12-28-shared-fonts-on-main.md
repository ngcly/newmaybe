# Agent Note: Shared Fonts Hosted and Versioned on Main

Status: implemented

## Problem

Seven independently deployed sub-apps (`newmaybe.com` + 6 subdomains) share the same Chinese serif typography (`Noto Serif SC`, `Cormorant Garamond`, plus Study's `Ma Shan Zheng` and rare-glyph subsets). Bundling Fontsource slices inside every app duplicates megabytes of woff2 assets across deploys, prevents cross-subdomain HTTP caching, and risks visual font drift.

## Decision

`apps/main` is the single publisher of versioned shared font stylesheets (`https://newmaybe.com/fonts/<FONT_VERSION>/fonts.css` and `fonts-study.css`), built by `scripts/build-shared-fonts.ts` into the gitignored `apps/main/public/fonts/<version>/` directory before main dev/build.

- All 7 apps link these sheets via `@newmaybe/shared-styles/FontStylesheet.astro` (Astro) or `sharedFonts()` Vite plugin (React).
- Apps never import `@fontsource/*` or Google Fonts directly (except build-time satori OG PNG generation reading local `.woff` buffers in `apps/main/src/pages/og/[slug].png.ts`).
- `fonts-study.css` is opt-in (`includeStudyFonts: true`) so the other 6 apps do not parse Study-only `@font-face` rules on first paint.
- Changing font slices requires bumping `FONT_VERSION` and deploying `main` before sub-apps.

## Alternatives considered

- **Bundle `@fontsource/*` inside every app**: Strongest argument is zero cross-origin/deploy ordering dependency between `main` and subdomains. Rejected because CJK font slices balloon deploy sizes 7x and break shared browser cache across subdomains.
- **Load from Google Fonts CDN**: Strongest argument is zero build scripting. Rejected due to unreliable latency/availability for mainland Chinese readers and lack of control over rare classical CJK glyphs needed by `study`.

## Consequences

- Cross-subdomain navigation reuses immutable hashed woff2 files with a single cache entry, enforced by payload budgets in `scripts/check-budgets.ts`.
- Accepted cost: font version upgrades have a strict deploy order (`main` first, then sub-apps), and local E2E previews point `NEWMAYBE_FONTS_ORIGIN` to the local `main` preview server.
