# Agent Note: Dependencies Over Hand-Rolling (Within Budgets)

Status: implemented

## Problem

Because this monorepo intentionally keeps shared packages lean and enforces strict gzip payload budgets, AI agents can over-correct into an imaginary "never add npm packages" rule—hand-rolling fragile parsers, sanitizers, or protocol code—or swing the other way and pull in heavy libraries that blow up bundle sizes.

## Decision

Adding a well-maintained dependency is encouraged when it satisfies all four gates:

1. **Net simplification**: It replaces non-trivial, error-prone hand-rolled code (e.g., parsing, validation, sanitization, diffing) rather than wrapping a 10-line helper.
2. **Budget compliance**: The affected app still passes `npm run budget` (gzip JS/CSS limits) and `npm run knip` (no unused dependencies left behind).
3. **Boundary fit**: It does not break frozen architectural seams (`apps/main` stays framework-free Vanilla CSS; `packages/design-tokens` and `packages/ai-client` stay zero-dependency; apps never depend on `@fontsource/*`).
4. **Package health**: Maintained, ESM/TypeScript-friendly, and compatible with Node 22 / Cloudflare Workers where applicable.

## Alternatives considered

- **Zero-new-dependencies policy**: Strongest argument is minimal supply-chain surface and tiny bundles. Rejected because AI agents waste context re-implementing edge-case-heavy parsers and security utilities poorly.
- **Unrestricted package installation**: Strongest argument is fastest initial prototyping. Rejected because 7 apps rapidly accumulate overlapping libraries, dead dependencies, and bloated JS payloads.

## Consequences

- Clear, objective rubric for deciding when to install a package vs. write focused local code.
- Accepted cost: every new dependency requires checking `npm run budget` and keeping `knip.json` clean.
