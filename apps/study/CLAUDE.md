# apps/study — Study (`study.newmaybe.com`)

React 19 + Tailwind v4 + Vite classical book library & reader (林下书房) with reading progress tracking, interactive practice exercises, and classical poetry reading mode. Dev port: `4327` (`npm run dev:study`).

## Key Structure & Rules

- **Fonts & rare glyphs**: Links both `fonts.css` and `fonts-study.css` (Ma Shan Zheng + ZCOOL XiaoWei + rare-glyph subsets) via `sharedFonts({ includeStudyFonts: true })` in `apps/study/vite.config.ts`. Never import `@fontsource/*` or Google Fonts.
- **Rare character coverage**: Classical texts may introduce CJK characters missing from Fontsource slices. Run `npm run fonts:rare` to rebuild subsets in `packages/shared-styles/rare-glyphs/` whenever texts gain new rare characters (`npm test` verifies coverage).
- **Text normalization**: Classical text proofreading and punctuation/quote/PUA normalization helpers live in `scripts/normalize-texts.ts`, `scripts/cjk-punctuation.ts`, `scripts/cjk-quotes.ts`, and `scripts/private-use-characters.ts`. Keep CJK punctuation full-width between CJK characters.
- **Tokens & styling**: Import `@newmaybe/shared-styles/tokens.css` at the top of `apps/study/src/index.css` before Tailwind; do not redeclare `:root` token variables or hardcode hex colors.
- **Data catalog**: `apps/study/src/data/catalog.ts` is locked in `scripts/check-arch.ts` file-size ceilings; split new book metadata or reader modules cleanly rather than growing oversized files.

## Local Checks

```bash
npx vitest run apps/study scripts/build-shared-fonts.test.ts
npm run typecheck -w apps/study && npm run build:study && npm run budget -- study
```
