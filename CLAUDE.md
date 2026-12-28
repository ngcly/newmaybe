# CLAUDE.md

Root guide for AI agents working in **newmaybe** (Chinese personal brand site + 6 subdomains, npm Workspaces monorepo, Node 22.12+, Cloudflare Workers with Static Assets).

Keep this file concise and factual (enforced by `npm run check:arch`). Put app-specific details in local guides and design rationale in `.agents/notes/`.

## Monorepo Map

| Path | Role & Stack | Local Guide |
|---|---|---|
| `apps/main` | `newmaybe.com` — Astro 7 SSG, Vanilla CSS, Pagefind, OG, RAG JSON | `apps/main/CLAUDE.md` |
| `apps/graph` | `graph.newmaybe.com` — Astro 7 SSG + D3 force graph | — |
| `apps/ai` | `ai.newmaybe.com` — React 19, Vite, RAG + Workers AI / BYO key | — |
| `apps/lab` | `lab.newmaybe.com` — Astro 7 SSG, Canvas/WebGL/Web Audio experiments | — |
| `apps/studio` | `studio.newmaybe.com` — React 19, Tailwind v4, creative studio (cards, posters, formatter, prompts, assets) | — |
| `apps/study` | `study.newmaybe.com` — React 19, Tailwind v4, classical library & reader | `apps/study/CLAUDE.md` |
| `apps/club` | `club.newmaybe.com` — React 19, Tailwind v4, Worker + D1 + Featured Editions | `apps/club/CLAUDE.md` |
| `packages/` | `@newmaybe/content`, `@newmaybe/design-tokens`, `@newmaybe/shared-styles`, `@newmaybe/ai-client`, `@newmaybe/ui` | `packages/CLAUDE.md` |
| `scripts/` | Dev runner, content CLI, token/font/featured builders, budget & arch guards | — |
| `DEPLOY.md` | Cloudflare Workers, D1 migrations, secrets, and font-version deploy order | `DEPLOY.md` |
| `.agents/notes/` | Causal decision notes (`implemented/`, `archived/`) — no `INDEX.md` | `.agents/notes/README.md` |

## Non-Negotiable Invariants

1. **Workspace boundaries**: `apps/*` never import each other; share code via `packages/*`. `packages/*` never import `apps/*`. `apps/club` client code never runtime-imports `apps/club/src/server/*`.
2. **Design tokens & shared fonts**: Edit tokens only in `packages/design-tokens/src/index.ts`, then run `npm run tokens:build`. Never hardcode hex colors, never import `@fontsource/*` or Google Fonts in apps, and never hand-edit generated token/theme-bootstrap files.
3. **One-way migrations, no dual-version runtime compat**: When schemas, routes, or storage formats evolve, migrate data forward in dedicated migration scripts and keep runtime readers strictly on the current contract.
4. **Dependencies over hand-rolling**: Adding a maintained package is preferred over fragile hand-rolled code when it nets simplification, stays within `npm run budget` and `npm run knip`, and preserves core seams (see `.agents/notes/implemented/2026-12-28-dependencies-over-hand-rolling.md`).
5. **Content workflow**: Create content via `npm run new` (`post`, `fragment`, `note`, `excerpt`) — never hand-write empty YAML keys (`mood:` becomes `null`, which Zod rejects). Use local dates in scripts, never UTC `toISOString()`.
6. **Domain-based tests only**: Never create PR/review/audit/fix-named test files; add regression cases to the matching domain spec in `e2e/` or unit test suite.
7. **Non-trivial changes require a Note**: Changes to architecture, cross-package contracts, storage/D1 schema, security, or build/deploy invariants must ship with a note in `.agents/notes/implemented/` and a code anchor comment pointing to it. Skip notes for routine UI tweaks or content posts.

## Targeted Local Verification (Never Default to Full Suite)

Run only the checks covering what you changed; leave full 7-app matrix & browser runs to CI unless changing global infra:

| Changed Area | Local Commands |
|---|---|
| Any code, docs, or rules | `npm run lint && npm run format:check && npm run check:arch` |
| `packages/design-tokens` | `npm run tokens:build && npm run tokens:check && npm run typecheck:packages && npm test` |
| `packages/*` or `scripts/*` | `npm run typecheck:packages && npm run typecheck:scripts && npm test && npm run knip` |
| Single app `apps/<name>` | `npm run typecheck -w apps/<name> && npm run build:<name> && npm run budget -- <name>` + targeted `vitest` / `playwright` |
| Content in `packages/content` | `npm run audit && npm run build:main` |

## Sub-app Quick Notes (`graph`, `ai`, `lab`, `studio`)

- **`apps/graph`** (`:4322`): Astro 7 SSG reading shared collections at build time; View Transitions enabled.
- **`apps/ai`** (`:4324`): Fetches `all-content.json` from `main` for keyword-ranked RAG; free tier uses Workers AI, BYO keys stay in `localStorage` and call providers directly.
- **`apps/lab`** (`:4325`): Five standalone Astro Canvas/Web Audio experiments (`audio-zen`, `floating-verse`, `ink-flow`, `zen-writer`, index).
- **`apps/studio`** (`:4326`): React 19 + Tailwind v4 creative workshop (poster canvas, fragment/excerpt card exporter, CJK/EN formatter, inspiration engine, asset gallery).
