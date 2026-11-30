# Security Policy

## Supported versions

Security fixes are released for the latest published version of `@maxsoftlk/playwright-rca-reporter`.

## Reporting a vulnerability

Please **do not open a public issue** for security problems.

Report privately through GitHub: open the repository's **Security** tab -> **Report a vulnerability**
(<https://github.com/osandadeshan/playwright-rca-reporter/security/advisories/new>).

Include the affected version, a description of the impact, and steps or a sample input to reproduce it. Please do not
include real secrets or credentials in a report. You can expect an acknowledgement within a few days; fixes are released
as a patch version and credited in the changelog unless you prefer otherwise.

## Scope and design notes

The package has **no runtime dependencies**, makes no network calls except the optional, opt-in webhook, and never
changes your test run's exit code unless you configure `thresholds`.

Things that are in scope:

- Script injection or XSS in the generated `index.html` (all captured text is escaped).
- Command injection, path traversal or unintended file writes/deletions by the reporter or CLI.
- Leaking captured secrets into the AI-context files despite redaction.

Known and documented limitations (not vulnerabilities):

- Redaction is pattern-based and applies to the AI context only. `rca-report.json` and `index.html` contain the raw
  error text as captured by Playwright, so review them before sharing from runs that handle secrets.
- `rca.config.*` files and custom rule functions are executed as code; only use configs you trust.
- User-supplied regular expressions (custom rules, `redactPatterns`) can be slow if written pathologically.
- Windows absolute-path scrubbing is partial.
