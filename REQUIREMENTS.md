# Playwright Failure & Skip Root-Cause Analysis Reporter (npm package)

Working name: `playwright-rca-reporter` (placeholder; check `npm view <name>`, prefer a scope like `@your-org/playwright-rca-reporter` if taken). Report title: **Test Failure & Skip Root-Cause Analysis**.

## 1. Problem statement
Our Playwright (TypeScript) suite has many failed and skipped tests caused by frequent product changes. QA must open each test one by one. Many share a common cause (renamed locator, changed API, environment outage). Grouping by root cause lets QA fix one cause and unblock many tests, and lets an AI tool fix them in bulk.

## 2. Goals / Non-goals
Goals
- A custom Playwright Reporter that runs alongside the built-in HTML reporter and outputs a second standalone HTML report plus a JSON file.
- Group failed, timed-out, interrupted and skipped tests by root cause using deterministic rule-based classification.
- For each group, produce a ready-to-paste AI context block to fix the tests.
- Distribute as a public npm package that anyone can install and use in a Playwright + TypeScript project.

Non-goals (v1)
- Replacing the built-in HTML report.
- Auto-fixing tests (only context generation; optional hook later).
- Calling an LLM from inside the reporter (optional v2 plugin point).

## 3. Terminology
- `test('abc', ...)` -> "abc" is the **test title**. The full path (describe blocks > title) is `test.titlePath()`.
- Spec file = `test.location.file` (relative to project root) plus line number.
- Outcome per test = `test.outcome()` (`expected | unexpected | flaky | skipped`). Attempts are `TestResult.status` (`passed | failed | timedOut | skipped | interrupted`).

## 4. Reporter design (technical constraints)
- Hooks: `onBegin(config, suite)`, `onTestEnd(test, result)` (collect only, synchronous), `onEnd(result)` (classify, group, write files; Playwright awaits this).
- `onTestEnd` fires once per attempt (retries). Do NOT count failures there. In `onEnd`, iterate `suite.allTests()`, use `test.outcome()` and the last result (`test.results.at(-1)`) as the final attempt; keep earlier attempts as history.
- Wrap all reporter code in try/catch (Playwright swallows reporter exceptions). Log to stderr; never change the run's exit code. `printsToStdio()` returns false.
- Data per result: `status`, `errors[]` (message, stack, location, snippet), `attachments`, `annotations`, `steps`, `retry`, `duration`, `stdout/stderr`. Strip ANSI codes.
- Skipped tests: `test.skip()` is recorded as a `skip` annotation (type + description = reason). Statically skipped tests may have no reason; fall back to source location. Also detect `test.fixme`, `test.fail`, conditional skip in body, `describe.skip`, and tests not run because of dependency failure / `maxFailures` / interruption.

## 5. Report layout (single self-contained HTML, no CDN)
Header: run date, duration, project/environment, branch/commit (from env vars), totals (passed / failed / skipped / flaky), number of root causes, % of failures explained.

| Column | Content |
|---|---|
| No | Sequential number, sorted by affected-test count desc |
| Category | Failure or Skipped badge |
| Root Cause | Short name, e.g. "Locator not found / selector changed" |
| Detailed Description | Plain-language explanation, representative error (truncated, expandable), fix strategy, confidence |
| Affected Tests | Nested table: **Spec File** (path:line), **Test Title** (full describe path), project/browser, retries, duration, trace/screenshot links |
| AI Fix Context | "Copy" button + collapsible context pack (section 7) |

Features: search, filter (category/severity/spec/project), sort, collapse/expand, counts per group, "Copy all AI contexts", export CSV/JSON/Markdown, dark/light mode, print-friendly.

## 6. Root-cause taxonomy (rule-based, extensible)
Ordered rules: `{ id, category, name, description, match: { messageRegex[], stackRegex[], annotation, status, urlPattern }, severity, fixHint, owner? }`. First match wins; unmatched -> "Uncategorized" with a normalized fingerprint.

Default categories
1. Locator / selector not found or changed (strict mode violation -> separate "ambiguous locator")
2. Assertion mismatch: text / value / count
3. Timeout: navigation / goto / waitForURL / waitForResponse
4. Timeout: test or action timeout (slow app or missing wait)
5. Element not actionable (not visible, disabled, intercepted, detached)
6. API / network failures (4xx, 5xx, `net::ERR_*`, `ECONNREFUSED`)
7. Authentication / session / storageState expired
8. Test data issues
9. Environment / infrastructure (DNS, certificate, browser crash, `Target closed`, OOM)
10. Fixture / hook failure (`beforeAll`, `beforeEach`, global setup) - show the hook as root
11. Visual / snapshot mismatch
12. Test code error (TypeError, ReferenceError, import / compile error)
13. Flaky (passed on retry) - informational group
14. Skipped: explicit `test.skip` with reason / ticket
15. Skipped: `test.skip` without reason
16. Skipped: `test.fixme`
17. Skipped: conditional (browser/OS/env/feature flag)
18. Skipped: not run due to dependency failure, `maxFailures`, interruption
19. Uncategorized

Grouping refinement: sub-group by normalized fingerprint (strip numbers, UUIDs, timestamps, quoted values; keep selector / URL / API path). Prefer the cascading root (failing setup/hook) over downstream symptoms.
Optional signals: failing locator expression parsed from source, page URL, HTTP status, last git change on spec, recently changed app files.

## 7. "AI Fix Context" (per group)
Self-contained Markdown containing:
- Task: "Fix the following N tests failing with root cause X. Do not change app code. Keep test intent."
- Root cause, category, confidence, fix hint
- Environment: Playwright version, browser/project, baseURL, Node, OS
- Up to K representative tests (default 3) in detail, the rest as a compact list: file:line, full title, retries, error (ANSI stripped), call log, top stack frames, code snippet around failing line (+-15 lines), failing locator, page URL, artifact paths, recent git change
- Referenced page-object / helper file paths
- Project conventions from `aiGuidelines` in config
- Expected output: unified diff + short explanation + verify command (`npx playwright test <files> --project=<p>`)
- Redaction of tokens, passwords, emails, API keys (configurable) and size cap (default ~6k tokens per group)
Also emit `ai-context/<NN>-<slug>.md` per group and `all.md`.

## 8. Suggested extra features
- Trend over time (`history.json`): new vs recurring vs fixed causes, first-seen date; diff against previous run
- Owner suggestion via CODEOWNERS / git blame; Jira/Linear ticket links and ticket IDs from skip reasons
- Flaky detection and quarantine suggestions
- Skip hygiene: age of skip, skips without reason/ticket, stale `fixme`
- Impact score = affected tests x criticality tag (`@smoke`, `@critical`); tag breakdown
- CI: GitHub Actions summary (`$GITHUB_STEP_SUMMARY`), Slack/Teams webhook, artifact upload, opt-in exit-code thresholds
- Shard merge (merge multiple JSON files)
- Optional pluggable LLM classifier for "Uncategorized" (off by default, with redaction)
- Offline regeneration from Playwright's JSON reporter output

## 9. Configuration (`rca.config.ts`)
`outputDir`, `reportTitle`, `includeFlaky`, `includeSkipped`, `maxRepresentativeTests`, `maxContextChars`, `rules[]` (merge or override defaults), `redactPatterns[]`, `aiGuidelines`, `history { enabled, file, keepRuns }`, `git { enabled }`, `ci { summary, webhookUrl }`, `thresholds`.
Config may be passed as reporter options or loaded from `rca.config.(ts|js|json)`; options override file values. TS config loading must not require extra consumer tooling (bundle a small loader such as `jiti`, or support JSON/JS).

## 10. Non-functional requirements
- TypeScript strict mode; no runtime deps beyond Node/Playwright; HTML via template strings with inline CSS/JS
- Supports Playwright >= 1.40 (verify API usage; `TestResult.annotations` needs newer versions, otherwise use `test.annotations`)
- Overhead < 2 s for 5,000 tests; memory-safe (store trimmed errors only)
- Works with sharding, retries, multiple projects, `--last-failed`, `workers > 1`
- HTML-escape all error text (XSS); accessible tables
- Never throws; deterministic output; unit-tested

## 11. Repository structure
```
src/
  index.ts              # Reporter class (default export) + public API exports
  collector.ts
  classifier.ts
  rules/default-rules.ts
  grouping.ts
  ai-context.ts         # build + redact
  html-renderer.ts
  history.ts
  git.ts
  config.ts             # defineConfig, loader
  cli.ts                # init | build | merge
  types.ts
tests/                  # unit + integration (pack & install)
examples/               # esm and cjs sample projects (not published)
.github/workflows/      # ci.yml, release.yml
README.md LICENSE CHANGELOG.md CONTRIBUTING.md package.json tsup.config.ts
```

## 12. npm package distribution
### 12.1 Consumer experience
```ts
// playwright.config.ts
reporter: [
  ['html'],
  ['playwright-rca-reporter', { outputDir: 'rca-report', configFile: 'rca.config.ts' }],
],
```
- Install: `npm i -D playwright-rca-reporter`
- CLI: `npx playwright-rca init` (create `rca.config.ts`), `npx playwright-rca build --input results.json` (regenerate offline), `npx playwright-rca merge <dirs...>` (merge shards)
- Public API: default reporter class, `defineConfig()`, `Rule`, `RcaConfig` types, `defaultRules`

### 12.2 Package requirements
- Build with `tsup` to dual ESM + CJS with `.d.ts`; must load in both module modes
- `package.json`: name, semver version, description, keywords (playwright, reporter, test-analysis, root-cause), license MIT, repository, bugs, homepage, `main`, `module`, `types`, `exports` map (`.` and `./package.json`), `bin`, `files: ["dist","README.md","LICENSE","CHANGELOG.md"]`, `sideEffects: false`, `engines.node >= 18`
- `peerDependencies`: `"@playwright/test": ">=1.40.0"`; never bundle Playwright; `import type` only
- Zero or minimal runtime dependencies; HTML template/CSS/JS inlined in `dist`
- No secrets, fixtures or source maps with private paths in the tarball; verify with `npm pack --dry-run`
- README (install, quick start, config reference, custom rules, screenshots, CI examples, FAQ, troubleshooting), LICENSE, CHANGELOG, CONTRIBUTING

### 12.3 Quality gates
- Unit tests (Vitest/Jest) + integration test: `npm pack`, install tarball into a fresh temp Playwright project, run demo suite, assert outputs
- CI matrix: Node 18/20/22 x Playwright minimum/latest; Linux plus Windows (path handling)
- Lint, `tsc --noEmit`, `publint`, `@arethetypeswrong/cli`

### 12.4 Release automation
- GitHub Actions: on release PR/tag, run gates then `npm publish --access public --provenance` (needs `id-token: write`); use npm automation token or trusted publishing; 2FA on maintainer account
- Changesets or semantic-release, Conventional Commits, auto CHANGELOG and GitHub Release
- `next` dist-tag for pre-releases
- Documented breaking-change policy; JSON output carries `schemaVersion`

## 13. Acceptance criteria
1. `npx playwright test` produces `rca-report/index.html`, `rca-report.json`, `ai-context/*.md` without affecting the standard report or exit code.
2. Every failed/timed-out/interrupted/skipped final-outcome test appears in exactly one group.
3. Retried-then-passed tests are never listed as failures (flaky only).
4. Table columns match section 5; Copy works offline.
5. Unit tests cover each default rule with >= 2 realistic error samples; >= 85% coverage on classifier/grouping.
6. Demo project with 10 intentionally broken tests demonstrates >= 6 categories.
7. `npm pack` tarball is under ~200 kB and contains only whitelisted files.
8. A clean project can install the tarball and use the reporter by package name in both ESM and CJS configs.
9. `publint` and `attw` report no errors.
10. Release workflow succeeds in a dry run before the first real publish.

## 14. Milestones
M1 collector + JSON; M2 classifier + grouping + tests; M3 HTML report; M4 AI context + redaction; M5 history/trend, CI summary, shard merge; M6 docs; M7 packaging, CLI, integration test, CI + release workflow, `0.1.0` on `next` tag, then `1.0.0`.

## 15. Implementation amendments (as shipped in 0.1.0)
This spec is the original intent. The shipped product deliberately differs as follows (see `CLAUDE.md` for details):

1. **Package name**: `@maxsoftlk/playwright-rca-reporter` (npm scope `maxsoftlk`).
2. **Two labels instead of one "Category" column.** *Execution Status* (Failure / Skipped / Flaky; JSON `category`) is what happened in the run.
   *Category* (JSON `reason`, e.g. Locator change, Text change, API / backend) is why. Assertion mismatches are refined by `reasons` rules
   into Text / Count / Attribute-value / Element-state / URL change. Custom rules may set `reason`.
3. **Table layout (section 5).** Visible columns are `#`, Execution status, Category, Root cause, Tests, Severity, Trend. *Detailed Description*,
   *AI Fix Context* (Copy button + preview) and *Affected Tests* moved into an in-place expandable detail row to keep the table scannable
   and free of layout shift. All the same content and features remain; copy works offline.
4. **Report design "D"**: dark by default with persisted light/dark switch, hero (pass-rate ring + headline + trend), six KPI tiles with
   percentages, a "Tests by category" chart, responsive stacked cards on small screens, print CSS.
5. **Built-in rules**: 21 (including the `uncategorized` fallback). `onTestEnd` is intentionally empty.
6. **Deferred**: CODEOWNERS owner suggestion, skip age, tag-based impact score.
7. **Release**: not published yet; the owner publishes manually (`npm publish --access public`) or via the Changesets workflow.
8. **CI**: the dev toolchain needs Node >= 22.12, so `verify` runs on Node 22/24 (Linux + Windows); the packed tarball is smoke-tested on Node 18/20/22 and Playwright 1.40.0/latest (Node 18 uses 1.61.0). Workflows trigger on `main` and `master`.
9. **Docs**: README has a step-by-step "How to use" and "Publishing to npm"; `SECURITY.md`, `CLAUDE.md` and `AGENTS.md` were added.
