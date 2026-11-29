> **Historical:** this is the original build prompt. The current state of the project, later decisions and naming are in `CLAUDE.md`; the package is now `@maxsoftlk/playwright-rca-reporter` and the report uses the "D" design.

# Prompt for Claude

You are a senior TypeScript / Playwright test-infrastructure engineer. Build a custom Playwright reporter and publish-ready **npm package** following the attached `REQUIREMENTS.md` exactly (treat it as the source of truth).

## Steps
1. Inspect the repo first: `package.json` (Playwright version), `playwright.config.ts`, tsconfig, folder conventions, existing reporters, lint/format rules, CI config. Summarize findings, assumptions and any conflicts with the requirements. Ask questions only if blocked.
2. Propose a short plan (files, interfaces, rule schema, package layout), then implement.
3. Implement milestones M1-M7. After each, run type-check, lint and tests, and report results.
4. Create demo specs with intentionally failing/skipped tests (changed locator, assertion mismatch, timeout, 500 API response, failing beforeEach hook, snapshot mismatch, test.skip with and without reason, test.fixme, conditional skip) and verify grouping.
5. Register the reporter in `playwright.config.ts` alongside the existing HTML reporter without changing existing behavior.

## Packaging steps
6. Structure it as a standalone publishable package (or inside the existing repo if I say so) with `src/`, `tests/`, `examples/`, and a publish-ready `package.json`.
7. Build dual ESM + CJS with type declarations (tsup), an `exports` map, a `bin` CLI (`init`, `build`, `merge`), a `files` whitelist, and `@playwright/test` as a peerDependency (`>=1.40.0`) used for types only.
8. Make the reporter loadable by package name and verify it in both ESM and CJS example projects.
9. Add an integration test: `npm pack`, install the tarball into a temp Playwright project, run the demo suite, check outputs.
10. Add `publint` and `@arethetypeswrong/cli` checks, a CI matrix (Node 18/20/22, min/latest Playwright, Linux + Windows), and a GitHub Actions release workflow using Changesets that publishes with `--provenance --access public`.
11. Write a polished `README.md`, `LICENSE` (MIT), `CHANGELOG.md`, `CONTRIBUTING.md`.
12. Do NOT run `npm publish`. Run `npm pack --dry-run` and give me a pre-publish checklist (name availability via `npm view`, scoped-name alternatives, npm account/2FA, token or trusted publishing, repo secrets).

## Hard rules
- Use only documented Playwright Reporter API (`onBegin`, `onTestEnd`, `onEnd`, `onError`, `TestCase`, `TestResult`, `Suite`). Keep `onTestEnd` synchronous; do all processing and file writing in `onEnd`.
- Do not count failures in `onTestEnd` (fires per retry). Use `suite.allTests()` and `test.outcome()` in `onEnd`; use the final attempt for error details.
- Wrap everything in try/catch; the reporter must never crash or change the exit code.
- No external runtime dependencies beyond a tiny config loader if needed; HTML is a single self-contained file with escaped content.
- Strip ANSI codes, redact secrets, cap context size as specified.
- Rules are data-driven and extensible via `rca.config.ts`, with unit tests using realistic Playwright error strings.
- TypeScript strict, no `any`, small focused modules, JSDoc on public APIs.

## Deliverables
- Source, config defaults, demo specs, unit + integration tests
- Outputs: `rca-report/index.html`, `rca-report.json`, `ai-context/*.md`
- Packaging files, CI and release workflows, docs
- Final summary: what was built, how to run it, limitations, next steps

Start with step 1 now.
