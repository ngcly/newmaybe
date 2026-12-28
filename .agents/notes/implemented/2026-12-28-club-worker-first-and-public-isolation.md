# Agent Note: Club Worker-First Routing and Public Data Isolation

Status: implemented

## Problem

`apps/club` combines a static React SPA with authenticated author drafts, admin review workflows, D1 persistence, per-article SEO metadata, and standalone featured editions. Letting Cloudflare Static Assets serve `index.html` first (or falling back to sample data when D1 is unavailable) risks leaking withdrawn/draft content, returning HTTP 200 SPA shells for missing articles, or confusing private drafts with approved public articles.

## Decision

`apps/club/wrangler.toml` keeps the `ASSETS` binding with `run_worker_first` enabled for `/articles`, `/articles/*`, `/featured`, `/featured/*`, `/me`, `/me/*`, `/admin`, `/admin/*`, and `/api/*`.

- Private drafts and submitted snapshots remain strictly separated from the approved public projection (`published_articles`). Revisions retain the previously approved public version until reviewed; withdrawal immediately blocks public APIs, article HTML, and linked featured edition assets.
- Ownership and admin privileges derive solely from server sessions (`CLUB_ADMIN_EMAILS`); write routes enforce same-origin checks, `X-Club-Request`, and optimistic version checks.
- Public endpoints never fall back to sample fixtures or local-storage drafts; unknown or withdrawn routes return a real HTTP 404.
- Client code (`apps/club/src/{components,hooks,lib}`) never runtime-imports `apps/club/src/server/*`.
- Historical anonymous rows are never claimed or exposed, and legacy hash routing is not supported alongside `/articles/:id`.

## Alternatives considered

- **Pure client-side SPA with `/api/*` only on the Worker**: Strongest argument is simpler routing and faster local Vite-only workflow. Rejected because `/articles/:id` and `/featured/:slug` need real 404s, per-article HTML/OG metadata, and server-side withdrawal enforcement before serving static assets.
- **Keep fallback sample data when D1 fails or is empty**: Strongest argument is prettier local frontend previews without Wrangler. Rejected because silent fallbacks hide broken production queries and violate editorial trust.

## Consequences

- Strong server-enforced visibility and withdrawal guarantees across API, SPA shells, and featured editions.
- Accepted cost: Vite dev (`npm run dev:club`) is frontend-only; full auth, D1, and SSR-like route verification require Wrangler or the server test suite.
