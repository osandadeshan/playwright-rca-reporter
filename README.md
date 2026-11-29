# @maxsoftlk/playwright-rca-reporter

[![npm version](https://img.shields.io/npm/v/@maxsoftlk/playwright-rca-reporter.svg)](https://www.npmjs.com/package/@maxsoftlk/playwright-rca-reporter)
[![CI](https://github.com/osandadeshan/playwright-rca-reporter/actions/workflows/ci.yml/badge.svg)](https://github.com/osandadeshan/playwright-rca-reporter/actions/workflows/ci.yml)
[![license](https://img.shields.io/npm/l/@maxsoftlk/playwright-rca-reporter.svg)](./LICENSE)
[![node](https://img.shields.io/node/v/@maxsoftlk/playwright-rca-reporter.svg)](https://nodejs.org)
[![dependencies](https://img.shields.io/badge/runtime%20dependencies-0-brightgreen.svg)](./package.json)

A Playwright reporter that answers **"why did this run fail?"** instead of listing 300 red tests.
It groups failed, timed-out, interrupted, skipped and flaky tests by **root cause** using deterministic,
rule-based classification, and writes:

- `rca-report/index.html` – a self-contained, searchable report with dark/light themes (no network, no external assets)
- `rca-report/rca-report.json` – machine-readable results (stable `schemaVersion`)
- `rca-report/ai-context/*.md` – one **ready-to-paste fix brief per root cause** (error, call log, code excerpt, hints), redacted and size-capped
- `rca-report/summary.md` – CI summary (also appended to `$GITHUB_STEP_SUMMARY`)

**No AI service, API key or subscription is involved.** The AI context files are generated entirely by this
package; you paste them into whatever assistant you like. Zero runtime dependencies.

![RCA report, dark theme](https://raw.githubusercontent.com/osandadeshan/playwright-rca-reporter/master/docs/report-dark.png)

<details>
<summary>Light theme</summary>

![RCA report, light theme](https://raw.githubusercontent.com/osandadeshan/playwright-rca-reporter/master/docs/report-light.png)

</details>

## Install

```bash
npm i -D @maxsoftlk/playwright-rca-reporter
```

Requires Node >= 18 and `@playwright/test` >= 1.40.

## Quick start

```ts
// playwright.config.ts
import { defineConfig } from '@playwright/test';

export default defineConfig({
  reporter: [
    ['html'], // keep your existing reporters
    ['@maxsoftlk/playwright-rca-reporter', { outputDir: 'rca-report' }],
  ],
});
```

Run your tests, then open `rca-report/index.html`. Works in ESM and CommonJS projects.
The reporter never changes the exit code of your run (unless you opt in to `thresholds`).

> Passing `--reporter=...` on the CLI replaces the reporters from your config, including this one.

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
