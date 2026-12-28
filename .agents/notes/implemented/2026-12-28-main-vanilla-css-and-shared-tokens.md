# Agent Note: Main Site Vanilla CSS and Shared Design Tokens

Status: implemented

## Problem

The main site (`apps/main`, pure Astro SSG) prioritizes minimal editorial CSS payload and calm typographic craft, whereas interactive React sub-apps (`studio`, `study`, `club`) benefit from Tailwind v4 utility classes. Without a single token authority, colors, dark mode, type scales, and corners drift across the 7 apps.

## Decision

`packages/design-tokens/src/index.ts` is the single source of truth for colors, theme bootstrap, `--fs-*` type scale, and `--corner-*` radii. Running `npm run tokens:build` generates CSS and pre-paint theme scripts; `npm run tokens:check` blocks drift in CI.

- `apps/main` uses pure Vanilla CSS (`@import '@newmaybe/shared-styles/tokens.css'`) with no CSS framework.
- React sub-apps import `@newmaybe/shared-styles/tokens.css` at the top of `index.css` before Tailwind v4, using `--fs-*` and `--corner-*` prefixes specifically to avoid colliding with Tailwind's `--text-*` and `--radius-*` variables.
- OG image rendering (`apps/main/src/lib/og-tokens.ts`) reads TS tokens directly because satori cannot evaluate CSS custom properties.
- New app code must not introduce hardcoded hex colors or bypass token scales (enforced by ratchets in `scripts/check-arch.ts`).

## Alternatives considered

- **Adopt Tailwind v4 in `apps/main` too**: Strongest argument is uniform styling syntax across all apps. Rejected because `apps/main` is an editorial typography site with vertical poetry layouts, view-transition choreography, and strict CSS budgets where semantic Vanilla CSS is clearer and avoids utility noise in Astro templates.
- **Maintain per-app CSS variable files**: Strongest argument is independent theme tuning per subdomain. Rejected because dark-mode chrome, cookie-shared theme transitions, and brand cohesion across all 7 domains immediately drift.

## Consequences

- Consistent light/dark editorial palette and zero theme flash across all 7 subdomains, backed by automated `tokens:check` and style ratchets.
- Accepted cost: contributors and AI agents must switch styling idioms between Vanilla CSS (`main`/`graph`/`lab`) and Tailwind v4 (`studio`/`study`/`club`), and must always run `npm run tokens:build` after editing tokens.
