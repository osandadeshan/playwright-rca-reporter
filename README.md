# 🔎 @maxsoftlk/playwright-rca-reporter

> **Stop reading 300 red tests. Read 5 root causes.**

[![npm version](https://img.shields.io/npm/v/@maxsoftlk/playwright-rca-reporter.svg)](https://www.npmjs.com/package/@maxsoftlk/playwright-rca-reporter)
[![CI](https://github.com/osandadeshan/playwright-rca-reporter/actions/workflows/ci.yml/badge.svg)](https://github.com/osandadeshan/playwright-rca-reporter/actions/workflows/ci.yml)
[![license](https://img.shields.io/npm/l/@maxsoftlk/playwright-rca-reporter.svg)](./LICENSE)
[![node](https://img.shields.io/node/v/@maxsoftlk/playwright-rca-reporter.svg)](https://nodejs.org)
[![dependencies](https://img.shields.io/badge/runtime%20dependencies-0-brightgreen.svg)](./package.json)

A Playwright reporter that **groups every failed, skipped and flaky test by its root cause** and gives you a
searchable HTML report, JSON, a CI summary and a **ready-to-paste fix brief for each cause**.

- 🧠 **Rule-based and deterministic.** Same input, same answer. No AI service, API key or subscription.
- 📦 **Zero runtime dependencies.** One self-contained HTML file that works offline.
- 🛡️ **Safe.** Never changes your test exit code and never crashes your run.
- 🌗 **Dark and light themes**, responsive, print-friendly.

![RCA report, dark theme](https://raw.githubusercontent.com/osandadeshan/playwright-rca-reporter/master/docs/report-dark.png)

<details>
<summary>🌞 See the light theme</summary>

![RCA report, light theme](https://raw.githubusercontent.com/osandadeshan/playwright-rca-reporter/master/docs/report-light.png)

</details>

## Contents

[Why](#why-this-exists) · [**How to use**](#how-to-use-step-by-step) · [What you get](#what-you-get) ·
[Configuration](#configuration) · [Custom rules](#custom-rules) · [AI fix context](#ai-fix-context) ·
[History and trend](#history-and-trend) · [CI](#ci) · [CLI](#cli) · [FAQ](#faq) · [Limitations](#limitations) ·
[**Publishing to npm**](#publishing-to-npm-maintainers) · [Security issues](#security-issues) · [License](#license)

## Why this exists

|                      | Without this reporter                 | With this reporter                                             |
| -------------------- | ------------------------------------- | -------------------------------------------------------------- |
| One renamed `testid` | 40 red tests, 40 similar stack traces | **1 root cause**, 40 affected tests listed under it            |
| "Why did it fail?"   | Open each failure and guess           | Category shown: _Locator change_, _API / backend_, _Test data_ |
| Skipped tests        | `test.skip()` quietly erodes coverage | Grouped by reason, with ticket ids and "no reason" flagged     |
| Asking for help      | Copy error, call log and code by hand | One click copies a redacted, size-capped fix brief             |
| "Is this new?"       | No memory of previous runs            | Each cause is marked **new**, **recurring** or **fixed**       |

## How to use (step by step)

Works with any existing Playwright **TypeScript** (or JavaScript) project. It takes about two minutes.

### Step 1. Check the requirements

- Node.js **18 or newer**
- `@playwright/test` **1.40 or newer** (you already have this if you use Playwright)

```bash
node -v
npx playwright --version
```

### Step 2. Install the package

Run this in your project folder (the one with `playwright.config.ts`):

```bash
npm i -D @maxsoftlk/playwright-rca-reporter
```

### Step 3. Add it to `playwright.config.ts`

Add one line to the `reporter` array. Keep the reporters you already use:

```ts
import { defineConfig } from '@playwright/test';

export default defineConfig({
  reporter: [
    ['list'],
    ['html', { open: 'never' }], // your existing reporters stay as they are
    ['@maxsoftlk/playwright-rca-reporter', { outputDir: 'rca-report' }], // 👈 add this
  ],
});
```

> ⚠️ Passing `--reporter=...` on the command line **replaces** the reporters in your config, including this one.

### Step 4. Ignore the generated folder

Add this line to `.gitignore`:

```gitignore
rca-report/
```

### Step 5. Run your tests as usual

```bash
npx playwright test
```

### Step 6. Open the report

```bash
open rca-report/index.html        # macOS
start rca-report\index.html       # Windows
xdg-open rca-report/index.html    # Linux
```

🎉 That's it. Failures are now grouped by root cause. Click a row to expand it.

### Step 7. Use the fix brief

Expand a root cause and click **Copy AI fix context**, then paste it into your assistant of choice. Or paste
`rca-report/ai-context/all.md` to cover every root cause at once. Nothing is sent anywhere by this package.

### Step 8 (optional). Customize it

```bash
npx playwright-rca init     # creates rca.config.mjs next to your Playwright config
```

Then see [Configuration](#configuration) and [Custom rules](#custom-rules). Typical tweaks: your own rules, project
conventions for the AI brief (`aiGuidelines`), extra redaction patterns, and CI `thresholds`.

### Step 9 (optional). Add it to CI

See [CI](#ci) for GitHub Actions snippets, trend history between runs and sharded runs.

**Notes for existing projects**

- No browsers, services or environment variables are needed to run it.
- Monorepos: use one `outputDir` per Playwright config, or merge them with `npx playwright-rca merge`.
- Works in ESM and CommonJS projects and ships its own TypeScript types.

## What you get

After each run, `rca-report/` contains:

| File              | What it is                                                                      |
| ----------------- | ------------------------------------------------------------------------------- |
| `index.html`      | Self-contained, searchable report (no network, no external assets)              |
| `rca-report.json` | Machine-readable results with a stable `schemaVersion`                          |
| `ai-context/*.md` | One **fix brief per root cause** (error, call log, code excerpt), plus `all.md` |
| `summary.md`      | CI summary, also appended to `$GITHUB_STEP_SUMMARY` on GitHub Actions           |
| `history.json`    | Run-over-run trend data (see [History and trend](#history-and-trend))           |

### Two labels on every root cause

- **Execution Status**: _what happened_ in the run: `Failure`, `Skipped` or `Flaky`.
- **Category**: _why_ it happened, for example _Locator change_, _Text change_, _Count change_, _Element state_,
  _URL change_, _Visual change_, _API / backend_, _Authentication / session_, _Environment / infrastructure_,
  _Test data_, _Test code bug_, _Timing / performance_, _Setup / hook failure_, _Known issue (fixme)_,
  _Conditional skip_.

Both can be filtered and sorted in the report and appear in the CSV / Markdown exports and the CI summary.

### How tests are grouped

Every non-passing test lands in **exactly one** group. Rules are checked in order and the first match wins. Tests with
the same rule and the same normalized error (numbers, ids, timestamps and quoted values are ignored), failing locator
or skip reason collapse into one group, ranked by number of affected tests and then severity.

<details>
<summary>All 21 built-in rules</summary>

| Execution Status | Rule ids                                                                                                                                                                                                                                                                                     |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Failure          | `hook-failure`, `hook-failure-fixture`, `snapshot-mismatch`, `ambiguous-locator`, `element-not-actionable`, `locator-not-found`, `timeout-navigation`, `auth-session`, `environment`, `test-data`, `api-network`, `test-code-error`, `timeout-action`, `assertion-mismatch`, `uncategorized` |
| Skipped          | `skip-fixme`, `skip-conditional`, `skip-with-reason` (ticket ids extracted), `skip-no-reason`, `skip-not-run` (dependency failed, interrupted)                                                                                                                                               |
| Flaky            | `flaky` (passed on retry)                                                                                                                                                                                                                                                                    |

</details>

### The HTML report

- **Overview**: pass-rate ring, a plain-English headline ("21 failures trace back to 17 root causes"), the change since
  the previous run, six KPI tiles with percentages, and a **Tests by category** chart.
- **Root-cause table**: click a row to expand it in place (no layout shift) and see the description, the copyable AI fix
  context and the affected tests with spec:line, project, retries, duration and trace/screenshot links.
- **Tools**: search, filter by status / category / severity / project / spec, sort, expand/collapse all, copy all AI
  contexts, export CSV / JSON / Markdown, print. Dark by default with a light/dark switch that is remembered.

## Configuration

Everything is optional. Pass options in the reporter entry, or put them in `rca.config.{mjs,js,cjs,json}` next to
your Playwright config (reporter options win over the file). Start from
[`rca.config.example.mjs`](./rca.config.example.mjs).

| Option                            | Default                                     | Description                                                                                           |
| --------------------------------- | ------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `outputDir`                       | `"rca-report"`                              | Output folder (relative to the Playwright config)                                                     |
| `reportTitle`                     | `"Test Failure & Skip Root-Cause Analysis"` | HTML title                                                                                            |
| `includeFlaky` / `includeSkipped` | `true`                                      | Include these groups                                                                                  |
| `rules` / `rulesMode`             | `[]` / `"merge"`                            | Custom rules; `"override"` uses only yours                                                            |
| `aiContext`                       | `true`                                      | Write `ai-context/*.md`                                                                               |
| `maxRepresentativeTests`          | `3`                                         | Tests described in detail per group                                                                   |
| `maxContextChars`                 | `24000`                                     | Size cap per fix brief (about 6k tokens)                                                              |
| `redactPatterns`                  | `[]`                                        | Extra regexes to redact from AI context                                                               |
| `aiGuidelines`                    | `[]`                                        | Project conventions added to every brief                                                              |
| `git.enabled`                     | `true`                                      | Include the last change to each failing spec file                                                     |
| `history.{enabled,file,keepRuns}` | `true, "history.json", 30`                  | Trend tracking                                                                                        |
| `ci.summary`                      | `"auto"`                                    | Append to `$GITHUB_STEP_SUMMARY` when it is set                                                       |
| `ci.webhookUrl` / `ci.webhookOn`  | none / `"failure"`                          | Slack/Teams-compatible webhook (also `RCA_WEBHOOK_URL`); sends counts and cause names, never errors   |
| `thresholds`                      | `{}`                                        | `maxFailed`, `maxUncategorized`, `maxNewRootCauses`, `maxSkippedWithoutReason`, `minExplainedPercent` |

Thresholds are opt-in and can only turn a passing run into a failing one. They never hide a failure.

## Custom rules

Teach the reporter about your own failures. Custom rules run before the built-in ones.

```js
// rca.config.mjs
export default {
  rules: [
    {
      id: 'payments-sandbox-down',
      category: 'failure', // Execution Status: 'failure' | 'skipped' | 'flaky'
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

`match` conditions are ANDed and arrays inside a condition are ORed. Available conditions: `messageRegex`,
`snippetRegex`, `stackRegex`, `annotation`, `annotationDescription` (`present` / `absent`),
`annotationDescriptionRegex`, `status`, `outcome`, `urlPattern`, `hook`, and `custom(ctx)` (code configs only). A
custom rule with a built-in `id` replaces that rule. Malformed rules are skipped with a warning instead of breaking
the run.

## AI fix context

Each root cause gets a Markdown brief: the task, classification and fix strategy, environment, representative
failures (error, call log, stack frames, code around the failing line, artifact paths) and your `aiGuidelines`. It is
trimmed to fit `maxContextChars` by dropping detail step by step, never by cutting a code block in half.

- **Redaction**: JWTs, bearer tokens, AWS / GitHub / Slack / Stripe keys, URL credentials, `key=value` secrets, query
  tokens, emails, private keys and your `redactPatterns` are replaced. Absolute project paths become relative.
- **Prompt-injection guard**: all captured text is labelled as untrusted data.
- **No lock-in**: the brief is plain Markdown, so use it with any assistant, or none.

## History and trend

With `history.enabled`, every run is appended to `rca-report/history.json` (re-running the same run id adds nothing),
and each cause is marked **new**, **recurring** or **fixed** with its first-seen date.

**Keep that file between CI runs**, otherwise every run looks new. GitHub Actions example (restore before the tests,
save after):

```yaml
- uses: actions/cache@v4
  with:
    path: rca-report/history.json
    key: rca-history-${{ github.ref_name }}-${{ github.run_id }}
    restore-keys: |
      rca-history-${{ github.ref_name }}-
- run: npx playwright test
```

Use one history per branch or suite, and merge shards before comparing runs.

## CI

```yaml
# GitHub Actions
- run: npx playwright test
- uses: actions/upload-artifact@v4
  if: always()
  with: { name: rca-report, path: rca-report }
```

A summary table is appended to the job summary automatically.

**Sharded runs**

```bash
npx playwright test --shard=1/3     # each shard writes its own rca-report/ (upload as artifacts)
npx playwright-rca merge shard-1 shard-2 shard-3 --out rca-merged
```

## CLI

```text
playwright-rca init                           create rca.config.mjs and print the config snippet
playwright-rca build --input rca-report.json  regenerate the HTML / AI context from a JSON report
playwright-rca merge <dir|json>... --out dir  merge shard reports
```

## FAQ

**Nothing is written.** Check that the reporter is listed in `reporter` and that you did not pass `--reporter` on the
command line. Problems inside the reporter are printed as `[rca] ...` warnings and never fail the run.

**Everything is "Uncategorized".** Add a [custom rule](#custom-rules), or open an issue with a sanitized error message
so a built-in rule can be added.

**Why is a skipped test "Not run"?** Tests that never executed (a dependency project failed, `maxFailures`, an
interrupted run) have no skip annotation, so they are grouped under `skip-not-run`.

**What happens when every test passes?** The report is still written, with an "All tests passed" headline and no root
causes.

**Does it send data anywhere?** No. The only network call is the optional webhook, which receives counts and
root-cause names, never error text.

## Limitations

- Classification is heuristic text matching. It explains _what_ failed, not always _why_, so treat group names as a
  strong hint.
- Redaction is pattern-based and applies to the AI context only. `rca-report.json` and the HTML report contain the raw
  error text, so review them before sharing from runs that handle secrets.
- Windows absolute-path scrubbing is partial.
- History is per output folder: partial runs (for example `--grep`) and shards make causes look "fixed" for tests that
  did not run. Merge shards before comparing.
- `rca.config.ts` loads only where the runtime can import TypeScript (inside Playwright, or Node >= 22.6 with
  `--experimental-strip-types`). Use `.mjs` or `.json` for the CLI.
- There is intentionally no LLM-based classifier.

## Publishing to npm (maintainers)

Only needed if you maintain this package. A published version can **never be overwritten**, so always bump the version
first. Versions are managed with [Changesets](https://github.com/changesets/changesets).

### What is a changeset?

A changeset is a small note file in `.changeset/` that says "this change is a patch / minor / major, and here is the
one-line summary". You create it with `npx changeset`. Later, `changeset version` **consumes** it: it bumps the version in
`package.json`, writes the summary into `CHANGELOG.md` and deletes the note. No note, no release.

You can release in two ways. Pick one per release and do not mix them:

|                                 | Manual                   | Automatic (GitHub Actions)                     |
| ------------------------------- | ------------------------ | ---------------------------------------------- |
| You run `npx changeset`         | Yes                      | Yes                                            |
| You run `npx changeset version` | **Yes** (Step 2)         | **No**, the workflow does it in the version PR |
| You run `npm publish`           | **Yes** (Step 6)         | **No**, the workflow does it                   |
| Git tag and GitHub Release      | You create them (Step 8) | Created by the workflow, `.tgz` attached       |

### One-time setup

1. Create an npm account at [npmjs.com](https://www.npmjs.com/signup) and turn on **2FA** (Account -> Two-Factor
   Authentication -> "Authorization and writes").
2. Own the `@maxsoftlk` scope: it is your username, or create a free organization named `maxsoftlk` at
   [npmjs.com/org/create](https://www.npmjs.com/org/create).
3. Check that `package.json` has `repository`, `homepage` and `bugs`, and that `bin` is `dist/cli.js` (no leading `./`).

### Release a new version (manual, step by step)

**Step 1. Describe the change.** Pick patch / minor / major and write a one-line summary:

```bash
npx changeset
```

**Step 2. Bump the version.** This updates `package.json` and `CHANGELOG.md` and deletes the changeset file:

```bash
npx changeset version
npm install --package-lock-only     # keep package-lock.json in sync
```

**Step 3. Verify everything.** The build runs typecheck, lint and all unit tests first:

```bash
npm run build
npm run test:integration
npm run check:package
npm pack --dry-run                  # expect 9 files and no "npm warn" lines
```

**Step 4. Commit and push** (so GitHub and npm match):

```bash
git add -A
git commit -m "chore: release vX.Y.Z"
git push origin master
```

**Step 5. Log in and check who you are:**

```bash
npm login
npm whoami                          # must print your npm username
```

**Step 6. Rehearse, then publish:**

```bash
npm publish --access public --dry-run
npm publish --access public        # enter your 2FA code when asked
```

> Do not add `--provenance` on your laptop. It only works inside CI.

**Step 7. Verify and tag:**

```bash
npm view @maxsoftlk/playwright-rca-reporter version
git tag vX.Y.Z && git push origin vX.Y.Z
```

**Step 8. Create the GitHub Release** (the tag from Step 7 must already be pushed). Either in the browser: repo ->
**Releases** -> **Draft a new release** -> choose tag `vX.Y.Z` -> title `vX.Y.Z` -> paste the matching section of
`CHANGELOG.md` as the notes -> optionally drag in the `.tgz` from `npm pack` -> **Publish release**. Or, with the
[GitHub CLI](https://cli.github.com) installed:

```bash
npm pack
gh release create vX.Y.Z --title "vX.Y.Z" --notes-file CHANGELOG.md ./maxsoftlk-playwright-rca-reporter-X.Y.Z.tgz
```

The package page can take a few minutes to refresh. Hard-reload it to see the new README.

> **If the Release workflow is also enabled** (the `NPM_TOKEN` secret exists), pushing your version bump to `master`
> starts it. It finds that `X.Y.Z` is already on npm and skips publishing, so nothing is published twice. It will not
> create the GitHub Release for you in that case, which is why Step 8 is manual. Never delete the changeset by hand: Step 2
> already consumed it.

<details>
<summary>Something went wrong?</summary>

| Error                                          | What to do                                                         |
| ---------------------------------------------- | ------------------------------------------------------------------ |
| `cannot publish over the previously published` | That version exists. Run Steps 1 and 2 again to bump it.           |
| `403` / `404` on publish                       | You are not logged in as an owner of `@maxsoftlk`. Check Step 5.   |
| `npm warn publish ... auto-corrected`          | Run `npm pkg fix`, rebuild and publish again.                      |
| `provenance ... not supported`                 | Remove `provenance` from your publish command or config (CI only). |

</details>

### Release automatically with GitHub Actions (recommended)

One version number is used everywhere: `package.json` = the npm version = the git tag `vX.Y.Z` = the GitHub Release.
The workflow publishes to npm **first** and only then tags and creates the GitHub Release, so a release page never
exists for a version that failed to publish.

**One-time setup (about 5 minutes)**

1. **Create an npm token.** Log in at [npmjs.com](https://www.npmjs.com) -> your avatar -> **Access Tokens** ->
   **Generate New Token** -> **Granular Access Token**. Name it `github-actions-rca`, set an expiry, under
   **Packages and scopes** choose **Read and write** for `@maxsoftlk/playwright-rca-reporter` (or the `@maxsoftlk`
   scope), and tick **Bypass two-factor authentication** (automation cannot type a 2FA code). Click **Generate** and copy
   the token (it starts with `npm_`). It is shown only once.
2. **Save it in GitHub.** Open your repo -> **Settings** -> **Secrets and variables** -> **Actions** ->
   **New repository secret**. Name: `NPM_TOKEN`. Secret: paste the token. Click **Add secret**.
3. **Allow the workflow to open pull requests.** Repo -> **Settings** -> **Actions** -> **General** ->
   **Workflow permissions** -> choose **Read and write permissions** and tick **Allow GitHub Actions to create and
   approve pull requests** -> **Save**.

**Every release after that**

1. Make your change and run `npx changeset` (choose patch / minor / major, write a one-line summary). Commit the
   generated `.changeset/*.md` file **with your change** and merge to `master`. Do **not** run `npx changeset version`
   or `npm publish` yourself; the workflow does both.
2. The **Release** workflow opens a pull request titled **"chore: version packages"** with the version bump and
   changelog. Review it.
3. **Merge that pull request.** The workflow builds, publishes `X.Y.Z` to npm with provenance, tags `vX.Y.Z`, creates the
   GitHub Release with the changelog as release notes, and attaches the `.tgz`.
4. Check the result: `npm view @maxsoftlk/playwright-rca-reporter version` and the repo's **Releases** page.

**What happens when you merge to `master`**

1. **A change that has a changeset:** the workflow opens or updates the **"chore: version packages"** pull request. It
   does not publish anything yet.
2. **Merging that pull request:** the workflow builds the package and publishes `X.Y.Z` to npm with provenance. It tags
   `vX.Y.Z` and creates the GitHub Release with the changelog as notes. A final step attaches the packed `.tgz` to the
   release.
3. **A merge with no changeset** (docs, CI, refactors you do not want released) publishes nothing.

Several changesets merged before the version PR is merged are combined into one release, and the biggest bump wins
(one `minor` plus two `patch` gives a `minor`).

### What CI checks

| Job      | What it does                                                                                                                                                                                 |
| -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `verify` | Typecheck, lint, unit tests with coverage gates, bundle (Node 22 and 24, Linux and Windows), `publint`, `attw`, `npm audit`, integration test, packs the tarball                             |
| `smoke`  | Installs the packed tarball into fresh ESM and CJS projects and runs a real suite on Node 18, 20 and 22 with Playwright 1.40.0 and latest (Node 18 uses 1.61.0, the newest that supports it) |

Developing this package needs Node >= 22.12. The published package supports Node >= 18.

## Security issues

Found a vulnerability? Please do not open a public issue. Report it privately through GitHub's **Report a vulnerability**
button on the repository's **Security** tab. Supported versions, scope, response expectations and known limitations are
in [SECURITY.md](./SECURITY.md).

## License

MIT. See [LICENSE](./LICENSE).
