# Agent Note: Club Featured Editions Rendered Outside React

Status: implemented

## Problem

"一期一文" (`/featured/:slug`) requires bespoke editorial art direction, typography, and lightweight animations per issue—each issue can look completely different from the club SPA without bloating the main React bundle or coupling issue styles to Tailwind/React lifecycles.

## Decision

Featured editions live as standalone HTML + relative-asset directories under `apps/club/featured/`, orchestrated by `apps/club/featured/catalog.json` and validated/built by `scripts/club-featured.ts` via a Vite plugin.

- `/featured` and `/featured/archive` are generated static documents; `/featured/:slug` serves an independent HTML edition with `<!-- club:head -->` and `<!-- club:nav -->` slots injected at build time.
- Draft and unlisted issue directories are excluded at build time, and the Worker intercepts `/featured` and `/featured/*` to reject unknown/draft/withdrawn editions instead of falling back to the SPA.
- Each edition declares exactly one source (`articleId` checked against D1 `published_articles` at runtime, or `sourcePost` validated at build time against `packages/content/posts/`).
- Only repository-reviewed static files are deployed—never arbitrary user-uploaded HTML—and each edition script is capped independently in `scripts/check-budgets.ts`.

## Alternatives considered

- **Render editions as lazy-loaded React routes inside `apps/club`**: Strongest argument is sharing React components and client navigation seamlessly. Rejected because bespoke per-issue CSS/DOM designs fight shared SPA styles, risk leaking CSS across routes, and tie archive longevity to future React upgrades.
- **Host editions as a separate 8th app/subdomain**: Strongest argument is complete deploy isolation. Rejected because featured editions need tight D1 withdrawal checks against `club`'s `published_articles` view and belong under `club.newmaybe.com/featured`.

## Consequences

- Every issue stays visually autonomous, lightweight (enforced per-script JS budget), and decoupled from React churn.
- Accepted cost: editorial issues follow the explicit slot/asset contract in `apps/club/featured/README.md`, and withdrawing a main-site `sourcePost` requires updating `catalog.json` and redeploying `club`.
