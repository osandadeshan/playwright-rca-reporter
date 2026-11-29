# Contributing

```bash
npm install
npm run build        # runs typecheck + lint + unit tests (with coverage gates), then bundles
npm test             # unit tests only
npm run test:integration   # packs the tarball and installs it into temp Playwright projects (needs network)
npm run check:package      # publint + are-the-types-wrong
```

## Classification accuracy

`tests/unit/default-rules.test.ts` holds a labelled corpus of real error messages. Every built-in rule must
have at least two samples, and the corpus runs on every `npm run build`. To change or add a rule:

1. Add the failing real-world message(s) to the corpus with the expected rule id.
2. Change `src/rules/default-rules.ts` (order matters, first match wins).
3. Run `npm test`; both the new samples and the old ones must pass.

## Report UI

The report markup lives in `src/html-renderer.ts` and its inline CSS/JS in `src/html-assets.ts`. Keep it dependency-free and
self-contained, keep rows toggling in place (no re-render, no layout shift), and cover behaviour with the jsdom tests in
`tests/unit/html-renderer.test.ts`. Project context for AI
tools is in `CLAUDE.md`; update it when behaviour changes.

## Hard rules

- Only the documented Playwright Reporter API; `onTestEnd` stays empty, all work happens in `onEnd`.
- The reporter must never throw or change the exit code (only opt-in thresholds may escalate it).
- No runtime dependencies. TypeScript strict, no `any`, JSDoc on public APIs.

## Releasing

The package is published as `@maxsoftlk/playwright-rca-reporter`; the publishing account must own the `maxsoftlk` npm scope.

Add a changeset (`npx changeset`) with your PR. Merging the generated "Version Packages" PR publishes through
`.github/workflows/release.yml` with npm provenance.
