# apps/club — Writers Club (`club.newmaybe.com`)

React 19 + Tailwind v4 + Vite frontend paired with a Cloudflare Worker + D1 backend (`apps/club/src/worker.ts`) and standalone Featured Editions ("一期一文"). Dev port: `4328` (`npm run dev:club`, frontend-only; auth & D1 require local Wrangler).

See also `apps/club/AUTHOR-WORKSPACE.md`, `apps/club/featured/README.md`, and `DEPLOY.md`.

## Layer Boundaries

- `apps/club/src/server/` — Worker-only HTTP, auth, Gmail OTP, manuscripts, D1 queries, SSR-like HTML pages.
- `apps/club/src/{components,hooks,lib}/` — Browser React client. **Never runtime-import `src/server/*`** (`import type` only; enforced by ESLint and `npm run check:arch`).
- `apps/club/featured/` — Independently designed static HTML editions outside React, configured via `apps/club/featured/catalog.json` and built by `scripts/club-featured.ts`.

## Worker, Security & Data Invariants

- **Worker-first routing**: Keep `ASSETS` binding and `run_worker_first` in `apps/club/wrangler.toml` for `/articles`, `/articles/*`, `/featured`, `/featured/*`, `/me`, `/me/*`, `/admin`, `/admin/*`, and `/api/*`. See `.agents/notes/implemented/2026-12-28-club-worker-first-and-public-isolation.md`.
- **Canonical URLs**: Article pages use History API `/articles/:id` (never legacy hash routing). Worker returns per-article metadata + escaped readable HTML, or a real HTTP 404.
- **Draft / public isolation**: Private drafts and submitted snapshots are isolated from the approved `published_articles` projection. Revisions keep the previous approved version live until reviewed; withdrawal blocks public APIs, article HTML, and linked featured edition assets.
- **Auth & writes**: Email-code login via Gmail API; admin access strictly from `CLUB_ADMIN_EMAILS`. Ownership comes only from the server session. Writes require same-origin checks, `X-Club-Request`, and version checks.
- **No silent fallbacks**: Local editor backups are scoped by account + manuscript; public content never falls back to sample fixtures or local bodies. Historical anonymous rows are never claimed or publicly exposed.
- **Migrations**: Apply D1 migrations in `apps/club/migrations/` (through `0004_performance_indexes.sql`) and configure secrets before deployment.

## Featured Editions ("一期一文")

- `/featured` and `/featured/archive` are generated static documents; `/featured/:slug` serves a standalone HTML edition using `<!-- club:head -->` and `<!-- club:nav -->` slots and relative local assets. See `.agents/notes/implemented/2026-12-28-club-featured-editions-outside-react.md`.
- Draft/unlisted issue directories are excluded at build time and rejected by the Worker (no SPA fallback).
- Each edition declares exactly one source: `articleId` (runtime D1 `published_articles` check) or `sourcePost` (build-time validation against `packages/content/posts/`; withdrawing a main post requires updating `catalog.json` and redeploying Club).
- Only repository-reviewed HTML/assets are deployed; each edition script is bounded by `scripts/check-budgets.ts`.

## Local Checks

```bash
npx vitest run apps/club scripts/club-featured.test.ts scripts/club-featured-dev.test.ts
npm run typecheck -w apps/club && npm run build:club && npm run budget -- club
```
