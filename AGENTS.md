# AGENTS.md

Project guidance for AI coding agents lives in [`CLAUDE.md`](./CLAUDE.md). Read it first; it covers purpose, architecture,
commands, hard rules (never run `npm publish`, never change the reporter's exit code, no runtime dependencies), naming
conventions (Execution Status vs Category) and current status. The original spec is [`REQUIREMENTS.md`](./REQUIREMENTS.md).

Quick facts: package `@maxsoftlk/playwright-rca-reporter` (npm, MIT); dev toolchain needs Node >= 22.12 while the published package supports Node >= 18; verify changes with `npm run build` (typecheck + lint + unit tests + bundle), `npm run test:integration` and `npm run check:package`; releases go through Changesets (see `CLAUDE.md` -> Release / publishing). There are no skills or hooks configured for this project.
