# CLAUDE.md — project guide for AI assistants

> Read this first. It is the entry point for Claude Code and any other AI tool (also linked from `AGENTS.md`).
> `REQUIREMENTS.md` is the original spec (source of truth for intent; see its "Implementation amendments" section for
> where the shipped product intentionally differs). `README.md` is the user-facing doc.

## What this is

`@maxsoftlk/playwright-rca-reporter` — a custom **Playwright reporter** (npm package, MIT; 0.1.3 published, 0.1.4 prepared).
It groups failed / timed-out / interrupted / skipped / flaky tests by **deterministic, rule-based root cause** and writes:

- `rca-report/index.html` — self-contained HTML report (no network, no external assets)
- `rca-report/rca-report.json` — machine-readable (`schemaVersion` 1)
- `rca-report/ai-context/*.md` + `all.md` — ready-to-paste fix brief per root cause
- `rca-report/summary.md` — CI summary (also appended to `$GITHUB_STEP_SUMMARY`)
- `rca-report/history.json` — run-over-run trend (new / recurring / fixed)

**No AI service, API key or subscription is used anywhere.** AI context is generated locally by this package.
Zero runtime dependencies. There is intentionally no LLM classifier.

## Status (update this when it changes)

- Milestones M1–M7 done: core classifier/grouping, HTML/JSON, AI context, history/CI, CLI, packaging, docs, workflows.
- HTML report uses **design "D"** (dark default, hero + KPI tiles + category bars + expandable table) — see below.
- Package name/scope: `@maxsoftlk/...` (was `@maxsoft/...` earlier; renamed everywhere). Owner must hold the npm scope `maxsoftlk`.
- 0.1.3 is live on npm (published by the owner). A pending changeset (`.changeset/readme-rewrite.md`, README rewrite) will become **0.1.4** when the owner runs `npx changeset version`; it is **not yet published**. **Never run `npm publish` yourself** — the owner publishes manually (see "Release / publishing").
- README structure (user-facing, keep it precise and friendly): intro + why table, **How to use (step by step)** (9 numbered steps), what you get, configuration, custom rules, AI fix context, history/trend, CI, CLI, FAQ, limitations, **Publishing to npm (maintainers)** (numbered steps + error table). H2 headings are plain text (no emoji) so npm anchor links work; emoji only in the title and bullets.
- Gates last verified green: typecheck, eslint, 205 unit tests (coverage thresholds), integration test (4), `publint`, `attw`.

## Commands

```bash
npm run build              # prebuild gate (typecheck + lint + unit tests w/ coverage) THEN tsup (ESM+CJS+dts)
npm test                   # unit tests only (vitest)
npm run test:integration   # npm pack -> install tarball in temp Playwright projects (ESM + CJS); needs network
npm run check:package      # publint + @arethetypeswrong/cli
npm pack --dry-run         # confirm tarball = dist, README, LICENSE, CHANGELOG, package.json
```

The unit-test gate (including the classification-accuracy corpus) runs on **every build** via `prebuild`. Do not remove it.

## Hard rules (from the original brief — do not break)

1. Only the documented Playwright Reporter API (`onBegin`, `onTestEnd`, `onEnd`, `onError`, `TestCase`, `TestResult`, `Suite`).
2. `onTestEnd` stays **empty**; all processing/file writing happens in `onEnd` using `suite.allTests()` + `test.outcome()`
   (never count failures per-retry in `onTestEnd`). Final attempt gives error details.
3. The reporter must **never throw or change the exit code**. Only opt-in `thresholds` may escalate pass -> fail.
4. No runtime dependencies. TypeScript `strict`, no `any`, JSDoc on public APIs, small focused modules.
5. HTML is one self-contained file; all captured text escaped; JSON embedded via `safeJson` (escapes `< > &`, U+2028/2029 — write them as the escape sequences `\u2028` / `\u2029`, never raw characters).
6. Strip ANSI, redact secrets in AI context, cap context size (`maxContextChars`).
7. **Do NOT run `npm publish`.**

## Architecture (src/)

| File                                  | Role                                                                                                                                |
| ------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `index.ts`                            | Reporter class `RcaReporter` (default export) + public exports; `onEnd` orchestrates everything in try/catch                        |
| `collector.ts`                        | Playwright `TestCase`/`TestResult` -> plain `TestRecord`s (final attempt, annotations, code snippet, attachments)                   |
| `classifier.ts`                       | Ordered rule engine, first match wins; fingerprint + normalization; produces `Classification` (rule, category, **reason**, signals) |
| `rules/default-rules.ts`              | 21 built-in rules (15 failure incl. `uncategorized` fallback, 5 skipped, 1 flaky)                                                   |
| `grouping.ts`                         | Groups records by fingerprint, ranks (affected tests, then severity), summaries                                                     |
| `report.ts` / `types.ts`              | `RcaReport` shape, `SCHEMA_VERSION = 1`, `Rule`, `Group`, `Classification` types                                                    |
| `ai-context.ts` / `redact.ts`         | Markdown fix briefs (progressively trimmed, never cut mid-fence) and secret redaction                                               |
| `html-renderer.ts` / `html-assets.ts` | Report HTML (`renderHtml`) + inline `CSS` and `JS` strings                                                                          |
| `ci.ts`                               | `summary.md`, step summary, webhook (counts + root-cause names only, no error text), thresholds                                     |
| `history.ts` / `git.ts`               | Trend tracking (`HISTORY_SCHEMA_VERSION = 1`), last git change per spec file                                                        |
| `config.ts` / `config-loader.ts`      | Option defaults/`defineConfig`; `rca.config.{mjs,js,cjs,json}` (and `.ts` where runtime supports it)                                |
| `merge.ts` / `pipeline.ts`            | Shard merge; shared `generateOutputs` used by reporter and CLI                                                                      |
| `cli.ts` / `cli-main.ts`              | `playwright-rca init                                                                                                                | build | merge` (`node:util parseArgs`) |
| `text.ts`                             | ANSI stripping, truncation helpers                                                                                                  |

## Key concepts and naming (easy to get wrong)

- **Two labels per group.**
  - **Execution Status** = what happened: `Failure` / `Skipped` / `Flaky`. Stored as `Rule.category` / JSON `category` / `Group.category`.
  - **Category** = why: "Locator change", "Text change", "API / backend", ... Stored as `Rule.reason` / JSON `reason` / `Group.reason`.
    Assertion mismatches are refined by optional `Rule.reasons` (`{label, messageRegex[]}`) into Text change / Count change /
    Attribute-value change / Element state change / URL change; default "Value mismatch".
  - Custom rules may set `reason`; it defaults to the rule `name`. Fallback rule reason: "Uncategorized".
  - History (a decision, not an accident): an earlier attempt split assertion into 5 separate rules; the user rejected it. Keep one
    `assertion-mismatch` rule + `reasons`.
- **Grouping**: same rule + normalized fingerprint (`error | locator | skip-reason | file | status`) => one root cause.
  Normalization replaces UUIDs, ISO timestamps, quoted strings and numbers (incl. `1000ms`; regex `(?<![A-Za-z_\d])\d+(?:\.\d+)?`).
- **"Not run"**: tests that never executed (dependency failed, interrupted, `maxFailures`) group under `skip-not-run`.
- **Where displayed numbers come from**: Playwright version = `config.version`; duration = `result.duration` in `onEnd`
  (the reporter's own timing of the run, not read from the built-in HTML reporter).
- Playwright CLI `--reporter` replaces config reporters (README documents this).

## HTML report design "D" (src/html-renderer.ts, src/html-assets.ts)

- `<html data-theme="dark">` by default; toggle persists in `localStorage` key `rca-theme`; tiny inline boot script avoids flash.
- Layout: header (logo, title, env pill, theme button) -> hero (pass-rate SVG ring, headline sentence, trend sentence + expandable list,
  meta pills) -> 6 KPI tiles (Total, Passed, Failed, Skipped, Flaky, Root causes; each with % caption and share bar) ->
  "Tests by category" bars -> toolbar (search, status segmented buttons, category/severity/project/spec selects, sort, count) ->
  actions (expand/collapse all, copy all AI contexts, export CSV/JSON/Markdown, print) -> table.
- Table columns: No, Execution status, Category, Root cause, Severity, Trend, Tests (+ chevron). Each row has a hidden detail row with
  "Detailed description", "AI fix context" (copy button + preview), "Affected tests (n)" (spec:line, title, project, retries,
  duration, trace/screenshot links limited to a safe-path pattern).
- **No layout shift is a requirement**: one `<tbody class="g">` per group, rows toggled with `hidden` in place (never re-rendered),
  `table-layout: fixed` + `<colgroup>`, `scrollbar-gutter: stable`. Measured 0 shifts across all rows in Chromium.
  Rotate only the inner `.arw` icon (rotating the `td` caused hover overlap). Do not put `overflow:hidden` on the table (breaks sticky header).
- Responsive: stacked cards <= 900px, no horizontal overflow at 390px; print CSS; `<noscript>` shows all details.
- JS is ES5-style inside `String.raw`; event delegation on `#groups`; clipboard with `execCommand` fallback; CSV export neutralizes
  formula injection (`= + - @` prefixes).
- Light theme and dark theme share CSS variables (`--bg`, `--card`, `--accent`, `--fail`, `--skip`, `--flaky`, `--pass`, ...).
- The A/B/C/D design mock-ups used to pick this design were removed after design D was chosen; the real renderer is the only source.

## Tests

- `tests/unit/default-rules.test.ts` — labelled **accuracy corpus** (real Playwright error strings -> expected rule id, `reason`, and
  `category`). Every rule needs >= 2 samples. Add a corpus sample before changing a rule. Order of rules matters.
- `tests/unit/html-renderer.test.ts` — string assertions + jsdom client behaviour (filters, sort, in-place toggle, theme, copy, CSV).
- Others: `reason`, `grouping`, `ci`, `cli`, `history`, `redact`, `reporter`, `collector`, `merge-config`, `ai-context`.
- Coverage gates (v8): `classifier.ts` and `grouping.ts` >= 85 lines/functions/statements, 80 branches.
- `tests/integration/pack.test.ts` — packs, installs the tarball into ESM and CJS example projects, runs the demo suite, checks outputs.
- `examples/esm` and `examples/cjs` — demo Playwright projects with intentionally failing/skipped tests (33 tests, 23 root causes).
  Regenerate the demo report without re-running tests: `cd examples/esm && node ../../dist/cli.js build --input rca-report/rca-report.json --out rca-report`.
  Visual verification used headless Chromium (needs to run outside the Bash sandbox).

## Release / publishing (for the human owner)

1. npm account with 2FA; own the `maxsoftlk` scope (username or free org).
2. Push to GitHub; set `repository`, `homepage`, `bugs` in `package.json`.
3. `npm run build && npm run check:package && npm pack --dry-run`, then `npm login`, `npm publish --access public --dry-run`, then publish.
4. Local publishes must not enable provenance (it only works from CI); `publishConfig` has `access` only and the release workflow sets `NPM_CONFIG_PROVENANCE`. `bin` must be `dist/cli.js` without `./` (npm strips `./` bins).
5. Automated path (current behaviour): every push to `main`/`master` runs `.github/workflows/release.yml` (Changesets action). Pending changesets -> it opens/updates a "chore: version packages" PR; merging that PR runs `npm run release` (build + `changeset publish`, with provenance) and publishes to npm **only if the `NPM_TOKEN` repo secret exists** and Actions may create PRs. Without the secret nothing is published automatically. If the version in `package.json` is already on npm, `changeset publish` skips it. The Changesets action's own release creation is off (`createGithubReleases: false`; in practice it did not tag after 0.1.5 published). Instead a final idempotent step creates tag + GitHub Release `vX.Y.Z` with `gh` (notes = that version's CHANGELOG section, packed `.tgz` attached) once `package.json`'s version is on npm and the Release is missing; order is npm publish -> tag -> release, so versions always match. GitHub Packages is NOT configured (see README/CONTRIBUTING if added later). Detail: Changesets (`npx changeset`) + `.github/workflows/release.yml` (npm provenance, needs `NPM_TOKEN` or trusted publishing).
6. CI (`.github/workflows/ci.yml`): `verify` = build/test on Node 22 + 24 (dev toolchain needs Node >= 22.12), Linux + Windows; `smoke` = `scripts/smoke.mjs` on the packed tarball, Node 18/20/22 x Playwright 1.40.0/latest, except Node 18 uses Playwright 1.61.0 (Playwright >= 1.62 needs Node >= 20). The first GitHub run was green except the invalid Node 18 + latest combo (now fixed). Smoke was run locally only on Node 22. Workflows trigger on `main` and `master`. README has a "Publishing to npm (maintainers)" section with the exact commands.

## Known limitations (keep README in sync)

- Heuristic text matching; explains what failed more than why.
- Redaction applies to the AI context only; `rca-report.json` and HTML include raw error text.
- Windows absolute-path scrubbing partial; history is per output folder (partial runs/shards look like "fixed").
- `.ts` config files load only where the runtime can import TS.
- Deferred extras: CODEOWNERS owner suggestion, skip age, impact score by tags.
- JSON naming quirk: `category` = Execution Status, `reason` = Category. Rename is possible but would bump `schemaVersion`.

## Working conventions for AI assistants

- Run typecheck + lint + tests after each change; report real output, including failures.
- Edit files with the editor tools (macOS BSD `sed -i` needs a suffix; prefer Python/Edit).
- Keep this file, `README.md`, `CHANGELOG.md` and `REQUIREMENTS.md` amendments updated when behaviour changes.
- Treat user's data/project details as private; do not send them to external services.
