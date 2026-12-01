# @maxsoftlk/playwright-rca-reporter

[![npm version](https://img.shields.io/npm/v/@maxsoftlk/playwright-rca-reporter.svg)](https://www.npmjs.com/package/@maxsoftlk/playwright-rca-reporter)
[![CI](https://github.com/osandadeshan/playwright-rca-reporter/actions/workflows/ci.yml/badge.svg)](https://github.com/osandadeshan/playwright-rca-reporter/actions/workflows/ci.yml)
[![license](https://img.shields.io/npm/l/@maxsoftlk/playwright-rca-reporter.svg)](./LICENSE)
[![node](https://img.shields.io/node/v/@maxsoftlk/playwright-rca-reporter.svg)](https://nodejs.org)
[![dependencies](https://img.shields.io/badge/runtime%20dependencies-0-brightgreen.svg)](./package.json)

A Playwright reporter that answers **"why did this run fail?"** instead of listing 300 red tests.
It groups failed, timed-out, interrupted, skipped and flaky tests by **root cause** using deterministic,
rule-based classification, and writes a searchable report plus a ready-to-paste fix brief for each cause.

**No AI service, API key or subscription is involved.** Everything is generated locally by this package, and it has
zero runtime dependencies.

![RCA report, dark theme](https://raw.githubusercontent.com/osandadeshan/playwright-rca-reporter/master/docs/report-dark.png)

<details>
<summary>Light theme</summary>

![RCA report, light theme](https://raw.githubusercontent.com/osandadeshan/playwright-rca-reporter/master/docs/report-light.png)

</details>

## Table of contents

- [The problem](#the-problem)
- [How this reporter solves it](#how-this-reporter-solves-it)
- [Advantages](#advantages)
- [How it works (architecture)](#how-it-works-architecture)
- [Install](#install)
- [Add it to your Playwright TypeScript project](#add-it-to-your-playwright-typescript-project)
- [What you get](#what-you-get)
- [The HTML report](#the-html-report) · [Configuration](#configuration) · [AI fix context](#ai-fix-context) ·
  [History and trend](#history-and-trend) · [CI](#ci) · [Releasing](#releasing-to-npm-maintainers) · [CLI](#cli) · [FAQ](#faq-and-troubleshooting) ·
  [Limitations](#limitations)

## The problem

When a suite fails, Playwright's standard reports list every failing test separately. In practice:

- **One cause, many failures.** A renamed `data-testid` or a down API can turn 40 tests red. You read 40 near-identical
  stack traces to learn there is one thing to fix.
- **Triage is manual and repetitive.** Someone has to open each failure, decide whether it is a locator change, a
  backend outage, bad test data, a timing issue or a real bug, and group them mentally.
- **Skips hide risk.** `test.skip` and `test.fixme` with no reason, or tests that never ran because a dependency failed,
  quietly erode coverage.
- **Flaky tests blur the picture.** A test that passed on retry is easy to miss, and it is not a failure but it is not
  healthy either.
- **Context for fixing is scattered.** To ask a teammate or an AI assistant for help you copy the error, the call log,
  the code and the environment by hand, and you must remember to strip secrets first.
- **No trend.** It is hard to see whether this run has new problems or the same ones as last week.

## How this reporter solves it

1. **Collects** the final outcome of every test when the run ends (retries are handled: a test that passed on retry is
   _flaky_, never counted as a failure).
2. **Classifies** each non-passing test with an ordered, rule-based engine (first match wins). It looks at the error
   message, call log, stack, annotations, status and URL, and extracts signals such as the failing locator or HTTP status.
3. **Groups** tests that share a root cause: same rule plus a normalized fingerprint (numbers, ids, timestamps and
   quoted values are neutralized). One broken locator used by 12 tests becomes **one** root cause with 12 affected tests.
4. **Labels** each root cause twice: an **Execution Status** (Failure / Skipped / Flaky) and a **Category** that says
   why (Locator change, Text change, API / backend, Test data, Timing / performance, ...).
5. **Explains and prepares the fix**: a plain-language description, a fix strategy, severity and confidence, and a
   Markdown brief with the error, call log, code excerpt and your project conventions, redacted and size-capped.
6. **Tracks the trend** against previous runs: new, recurring or fixed root causes.

## Advantages

- **Fewer things to read**: triage a handful of root causes instead of hundreds of failures.
- **Deterministic and explainable**: the same input always gives the same result, and every group shows the rule that
  matched. No model, no network, no per-run cost, no data leaving your machine.
- **Zero runtime dependencies** and a single self-contained HTML file you can attach to a ticket or open offline.
- **Safe by design**: it never changes your test exit code (unless you opt in to thresholds), never throws into your run,
  and uses only the documented Playwright reporter API.
- **AI-ready without lock-in**: copy a brief into whichever assistant you use. Secrets (tokens, keys, emails, URL
  credentials) are redacted and captured text is labelled as untrusted data.
- **Extensible**: add your own rules, categories, conventions and redaction patterns without forking.
- **Built for CI**: job summary table, optional webhook, thresholds, shard merging and trend history.
- **Works alongside your existing reporters**: it complements the built-in HTML report rather than replacing it.

## How it works (architecture)

```text
  npx playwright test
          |
          v
  +-----------------------+    onBegin / onError / onEnd (documented API only)
  |  RcaReporter          |    onTestEnd is intentionally empty; all work happens in onEnd
  +-----------+-----------+
              |  suite.allTests() + test.outcome(), final attempt for error details
              v
  +-----------------------+
  |  Collector            |  -> plain test records (status, error, call log, annotations, attachments)
  +-----------+-----------+
              v
  +-----------------------+    ordered rules (built-in + yours), first match wins
  |  Classifier           |  -> rule, Execution Status, Category, severity, fingerprint, signals
  +-----------+-----------+
              v
  +-----------------------+
  |  Grouping             |  -> root causes ranked by affected tests, then severity
  +-----------+-----------+
              v
  +-----------------------+    history.json: new / recurring / fixed + first-seen
  |  History (optional)   |
  +-----------+-----------+
              v
  +--------------------------------------------------------------------------+
  |  Outputs  (rca-report/)                                                  |
  |  index.html | rca-report.json | summary.md | ai-context/*.md | history   |
  |  + optional: GitHub step summary, webhook, threshold checks              |
  +--------------------------------------------------------------------------+
```

Every stage is isolated: if one output fails (for example a webhook or an unwritable history file), the others are still
written and your test run is unaffected.

## Install

```bash
npm i -D @maxsoftlk/playwright-rca-reporter
```

Requires Node >= 18 and `@playwright/test` >= 1.40 (peer dependency). Works in ESM and CommonJS projects and ships its
own TypeScript types.

## Add it to your Playwright TypeScript project

Step by step, for an existing project that already has `playwright.config.ts`:

**1. Install**

```bash
npm i -D @maxsoftlk/playwright-rca-reporter
```

**2. Register the reporter** in `playwright.config.ts`, keeping the reporters you already use:

```ts
import { defineConfig } from '@playwright/test';

export default defineConfig({
  reporter: [
    ['list'],
    ['html', { open: 'never' }], // keep your existing reporters
    ['@maxsoftlk/playwright-rca-reporter', { outputDir: 'rca-report' }],
  ],
});
```

**3. Ignore the generated folder** in `.gitignore`:

```gitignore
rca-report/
```

**4. Run your tests as usual**

```bash
npx playwright test
```

**5. Open the report**

```bash
open rca-report/index.html        # macOS   (Windows: start ... | Linux: xdg-open ...)
```

You also get `rca-report/rca-report.json`, `rca-report/summary.md` and one brief per root cause in
`rca-report/ai-context/` (paste `ai-context/all.md` to cover everything at once).

**6. (Optional) Tune it.** Put options in the reporter entry, or in an `rca.config.mjs` next to your Playwright config
(`npx playwright-rca init` creates one): your own rules, `aiGuidelines` (project conventions added to every brief),
`redactPatterns`, `thresholds`, and so on. See [Configuration](#configuration).

**7. (Optional) Add it to CI** and keep the trend between runs: see [CI](#ci) and
[History and trend](#history-and-trend).

Notes for existing projects:

- Passing `--reporter=...` on the command line **replaces** the reporters from your config, including this one. Use
  the config file, or list `@maxsoftlk/playwright-rca-reporter` in the CLI value too.
- Monorepos and multiple projects: use one `outputDir` per Playwright config, or one shared folder with
  `npx playwright-rca merge`.
- The reporter does not need browsers, extra services or environment variables to run.

## What you get

Every non-passing test lands in **exactly one** group. Groups are ranked by number of affected tests, then severity.

| Category | Rule ids (built-in)                                                                                                                                                                                                                                                                          |
| -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Failures | `hook-failure`, `hook-failure-fixture`, `snapshot-mismatch`, `ambiguous-locator`, `element-not-actionable`, `locator-not-found`, `timeout-navigation`, `auth-session`, `environment`, `test-data`, `api-network`, `test-code-error`, `timeout-action`, `assertion-mismatch`, `uncategorized` |
| Skipped  | `skip-fixme`, `skip-conditional`, `skip-with-reason` (ticket ids extracted), `skip-no-reason`, `skip-not-run` (e.g. dependency failed, interrupted)                                                                                                                                          |
| Flaky    | `flaky` (passed on retry)                                                                                                                                                                                                                                                                    |

Each row has two labels:

- **Execution Status** – what happened in the run: `Failure`, `Skipped` or `Flaky` (the rule's `category` field in JSON / rules).
- **Category** – why it happened: _Locator change_, _Text change_, _Count change_, _Attribute / value change_, _Element state change_, _URL change_, _Visual change_, _API / backend_, _Authentication / session_, _Environment / infrastructure_, _Test data_, _Test code bug_, _Timing / performance_, _Navigation / timing_, _Setup / hook failure_, _Known issue (fixme)_, _Conditional skip_, and so on (the rule's `reason` field, refined by `reasons` for assertions).

Both can be filtered and sorted in the HTML report and are included in the CSV / Markdown exports and the CI summary.

Rules are ordered; the first match wins. Tests with the same root cause (same rule + normalized error / failing
locator / skip reason) collapse into one group, so one broken locator used by 12 tests is **one** root cause.

## The HTML report

- **Dark by default**, with a light/dark switch (remembered in the browser). Responsive down to phone widths, print-friendly.
- **Overview**: pass-rate ring, a plain-English headline ("21 failures trace back to 17 root causes"), the change since the
  previous run, six KPI tiles (total, passed, failed, skipped, flaky, root causes) with percentages, and a
  **Tests by category** chart.
- **Root-cause table**: No, Execution status, Category, Root cause, Severity, Trend, Tests. Click a row to expand it in place
  (no layout shift) and see the detailed description, the **AI fix context** (copy button + preview) and the affected tests
  with spec:line, project, retries, duration and trace/screenshot links.
- **Tools**: search, filter by status / category / severity / project / spec, sort, expand/collapse all, copy all AI contexts,
  export CSV / JSON / Markdown, print.

## Configuration

All options are optional. Pass them as reporter options, or put them in `rca.config.{mjs,js,cjs,json}` next to your
Playwright config (`npx playwright-rca init` creates one). Reporter options win over the file.

| Option                            | Default                                     | Description                                                                                           |
| --------------------------------- | ------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `outputDir`                       | `"rca-report"`                              | Output folder (relative to the Playwright config)                                                     |
| `reportTitle`                     | `"Test Failure & Skip Root-Cause Analysis"` | HTML title                                                                                            |
| `includeFlaky` / `includeSkipped` | `true`                                      | Include these categories                                                                              |
| `rules` / `rulesMode`             | `[]` / `"merge"`                            | Custom rules; `override` uses only yours                                                              |
| `aiContext`                       | `true`                                      | Write `ai-context/*.md`                                                                               |
| `maxRepresentativeTests`          | `3`                                         | Tests described in detail per group                                                                   |
| `maxContextChars`                 | `24000`                                     | Cap per context pack (~6k tokens)                                                                     |
| `redactPatterns`                  | `[]`                                        | Extra regexes redacted from AI context                                                                |
| `aiGuidelines`                    | `[]`                                        | Project conventions added to every context                                                            |
| `git.enabled`                     | `true`                                      | Include the last change to each failing spec file                                                     |
| `history.{enabled,file,keepRuns}` | `true, "history.json", 30`                  | Trend tracking (see below)                                                                            |
| `ci.summary`                      | `"auto"`                                    | Append to `$GITHUB_STEP_SUMMARY` when set                                                             |
| `ci.webhookUrl` / `ci.webhookOn`  | – / `"failure"`                             | Slack/Teams-compatible webhook (also `RCA_WEBHOOK_URL`)                                               |
| `thresholds`                      | `{}`                                        | `maxFailed`, `maxUncategorized`, `maxNewRootCauses`, `maxSkippedWithoutReason`, `minExplainedPercent` |

See [`rca.config.example.mjs`](./rca.config.example.mjs).

### Custom rules

```js
export default {
  rules: [
    {
      id: 'payments-sandbox-down',
      category: 'failure', // 'failure' | 'skipped' | 'flaky'
      name: 'Payments sandbox unavailable',
      description: 'The payment provider sandbox rejected the request.',
      match: { messageRegex: ['sandbox\\.payments\\.example'] },
      severity: 'high', // low | medium | high | critical
      fixHint: 'Check the provider status page.',
      reason: 'Third-party outage', // shown in the Category column (defaults to `name`)
      fingerprint: 'error', // 'error' | 'locator' | 'skip-reason' | 'file' | 'status'
    },
  ],
};
```

`match` conditions are ANDed; arrays inside a condition are ORed. Available: `messageRegex`, `snippetRegex`,
`stackRegex`, `annotation`, `annotationDescription` (`present`/`absent`), `annotationDescriptionRegex`, `status`,
`outcome`, `urlPattern`, `hook`, and `custom(ctx)` (code configs only). A custom rule with a built-in `id` replaces it;
new rules run before the built-ins. Malformed rules are skipped with a warning rather than breaking the run.

## AI fix context

Each root cause gets a Markdown brief containing the task, classification and fix strategy, environment, the
representative failures (error, call log, stack frames, code around the failing line, artifact paths) and your
`aiGuidelines`. It is built to fit `maxContextChars` by progressively dropping detail, never by cutting mid-fence.

- **Redaction**: JWTs, bearer tokens, AWS/GitHub/Slack/Stripe keys, URL credentials, `key=value` secrets, query tokens,
  emails, private keys and your `redactPatterns` are replaced; absolute project paths are made relative.
- **Prompt-injection guard**: all captured text is labelled as untrusted data.
- Copy a single pack from the HTML report, or paste `ai-context/all.md`.

## History and trend

With `history.enabled`, each run is appended (keyed by run id, so re-runs are idempotent) to
`rca-report/history.json`, and groups are marked **new**, **recurring** or **fixed**, with first-seen dates.
**Persist that file between CI runs** (cache or artifact), otherwise every run looks new.

GitHub Actions example (restore before the tests, save after):

```yaml
- uses: actions/cache@v4
  with:
    path: rca-report/history.json
    key: rca-history-${{ github.ref_name }}-${{ github.run_id }}
    restore-keys: |
      rca-history-${{ github.ref_name }}-
- run: npx playwright test
```

Use a separate history per branch or suite, and merge shards before comparing runs.

## CI

```yaml
# GitHub Actions
- run: npx playwright test
- uses: actions/upload-artifact@v4
  if: always()
  with: { name: rca-report, path: rca-report }
```

A summary table is appended to the job summary automatically. Use `thresholds` to fail the build on, for example,
uncategorized failures; thresholds can only escalate a passing run to failed, never hide a failure.

### Sharded runs

```bash
npx playwright test --shard=1/3     # each shard writes its own rca-report/ (upload as artifacts)
npx playwright-rca merge shard-1 shard-2 shard-3 --out rca-merged
```

## Releasing to npm (maintainers)

Versions follow semver and are managed with [Changesets](https://github.com/changesets/changesets). A published version
can never be overwritten, so always bump the version first.

### One-time setup

1. An npm account with 2FA that owns the `@maxsoftlk` scope (your username, or a free org created at npmjs.com/org/create).
2. `package.json` already contains `repository`, `homepage` and `bugs`; `bin` must stay `dist/cli.js` (no leading `./`).
3. For automated releases, add an **`NPM_TOKEN`** repository secret (npm: Access Tokens -> Granular token with
   read/write on this package, bypassing 2FA for automation) and enable **Settings -> Actions -> General -> Allow GitHub
   Actions to create and approve pull requests**.

### Manual release

```bash
# 1. Describe the change (choose patch / minor / major and write a summary)
npx changeset

# 2. Consume the changeset: bumps package.json and writes CHANGELOG.md
npx changeset version
npm install --package-lock-only          # keep package-lock.json in sync

# 3. Verify (typecheck, lint, 205+ unit tests, bundle, package checks)
npm run build
npm run test:integration
npm run check:package
npm pack --dry-run                       # expect 9 files and no "npm warn" lines

# 4. Commit and push
git add -A
git commit -m "chore: release vX.Y.Z"
git push origin master

# 5. Publish (never with --provenance from a laptop; it only works in CI)
npm whoami                               # must print your npm username
npm publish --access public --dry-run
npm publish --access public              # enter your 2FA code

# 6. Verify and tag
npm view @maxsoftlk/playwright-rca-reporter version
git tag vX.Y.Z && git push origin vX.Y.Z
```

### Automated release (GitHub Actions)

1. Add a changeset to your pull request (`npx changeset`) and merge it into `master`.
2. The **Release** workflow opens (or updates) a **"chore: version packages"** pull request containing the version bump
   and changelog.
3. Merging that pull request builds the package and publishes it to npm with provenance.

### Continuous integration

The **CI** workflow runs on every push to `main`/`master` and on pull requests:

| Job      | What it checks                                                                                                                                                                                                                     |
| -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `verify` | Typecheck, lint, unit tests with coverage gates and the classification-accuracy corpus, bundle (Node 22 and 24, Linux and Windows), `publint`, `attw`, `npm audit --omit=dev`, integration test, packs the tarball                 |
| `smoke`  | Installs the packed tarball into fresh ESM and CJS projects and runs a real Playwright suite on Node 18, 20 and 22 with Playwright 1.40.0 and latest (Node 18 uses 1.61.0, the newest release that supports it; Linux and Windows) |

Developing this package requires Node >= 22.12; the published package itself supports Node >= 18.

## CLI

```text
playwright-rca init                          create rca.config.mjs and print the config snippet
playwright-rca build --input rca-report.json regenerate HTML / AI context from a JSON report
playwright-rca merge <dir|json>... --out dir merge shard reports
```

## FAQ and troubleshooting

**Nothing is written.** Check that the reporter is in `reporter` and that you did not pass `--reporter` on the CLI.
Errors inside the reporter are printed as `[rca] ...` warnings and never fail the run.

**Everything is "Uncategorized".** Add a custom rule (see above); open an issue with a sanitized error message so a
built-in rule can be added.

**Why is a skipped test "Not run"?** Tests that never executed (a dependency project failed, `maxFailures`, interrupted)
have no skip annotation; they are grouped under `skip-not-run`.

**Does it send data anywhere?** No. The only network call is the optional webhook, which receives counts and
root-cause names, never error text.

## Limitations

- Classification is heuristic text matching: it explains _what_ failed, not always _why_. Treat group names as a
  strong hint and review low-confidence groups.
- Redaction is pattern-based and applies to the AI context only; `rca-report.json` and the HTML report contain the
  raw error text as captured. Do not publish them from runs that handle secrets without review.
- Windows absolute-path scrubbing is partial.
- History is per output folder: partial runs (e.g. `--grep`) or shards look like "fixed" causes for tests that did
  not run; merge shards before comparing.
- TypeScript `rca.config.ts` files are loaded only when the runtime can import TypeScript (inside Playwright, or Node >= 22.6
  with `--experimental-strip-types`); use `.mjs`/`.json` for the CLI.
- There is intentionally no LLM-based classifier.

## License

MIT
