# @maxsoftlk/playwright-rca-reporter

## 0.1.5

### Patch Changes

- 65fd4b2: Docs: add a dedicated "Security issues" section to the README that links to `SECURITY.md`, and describe changesets for both manual and automated releases.

## 0.1.4

### Patch Changes

- 543936a: Rewrite the README: a before/after "why" table, nine numbered "How to use" steps for an existing Playwright TypeScript project, a files-and-labels reference, and numbered step-by-step npm publishing instructions with a troubleshooting table.

## 0.1.3

### Patch Changes

- Fix the CI workflow (it only triggered on `main`, so the README badge never showed a status): run on `main` and `master`, build and test on Node 22/24, and smoke-test the packed tarball on Node 18/20/22 with Playwright 1.40.0 and latest on Linux and Windows. Add `npm audit` to CI, fix the release workflow and Changesets base branch, and document the npm release steps in the README.

## 0.1.2

### Patch Changes

- 46dcc6c: Add `SECURITY.md` (private vulnerability reporting, scope and known limitations), run `npm audit` in CI, and fix CI/release/Changesets branch settings to include `master`.

  Expand the README: problem statement, how it solves it, advantages, architecture diagram, step-by-step integration into a Playwright TypeScript project, and a GitHub Actions recipe for keeping `history.json`.

## 0.1.1

- Fix: the `playwright-rca` CLI is now installed (the `bin` path no longer has a leading `./`, which npm silently removed).
- Docs: npm badges, report screenshots (dark and light) and a clearer package page; project guide for AI tools (`CLAUDE.md`, `AGENTS.md`).

## 0.1.0

Initial release.

- Rule-based root-cause classification of failed, timed-out, interrupted, skipped and flaky tests (21 built-in rules, custom rules, fingerprint grouping).
- Self-contained HTML report (dark by default with light/dark switch, hero + KPI tiles with percentages, tests-by-category chart, filterable table with in-place expandable rows and no layout shift, responsive and print-friendly), `rca-report.json`, `summary.md`.
- Two labels per root cause: **Execution Status** (Failure / Skipped / Flaky) and **Category** (Locator change, Text change, API / backend, ...); custom rules can set `reason`.
- Deterministic, redacted, size-capped AI fix-context Markdown per root cause (generated locally; no AI service required).
- Run-over-run trend (new / recurring / fixed), GitHub step summary, opt-in webhook and thresholds.
- `playwright-rca` CLI: `init`, `build`, `merge` (shard reports).
