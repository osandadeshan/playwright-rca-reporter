// Smoke test for the packed tarball. Plain Node, no test framework, so it runs on Node 18/20 too
// (the dev toolchain needs Node >= 22, but the published package supports Node >= 18).
//
// Usage: node scripts/smoke.mjs <tarball.tgz | directory containing one>
// Env:   PW_VERSION  version of @playwright/test to install (default: latest)
import { spawnSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const PKG = '@maxsoftlk/playwright-rca-reporter';
const PW_VERSION = process.env.PW_VERSION ?? 'latest';
const WIN = process.platform === 'win32';
const NPM = WIN ? 'npm.cmd' : 'npm';

function fail(message) {
  console.error(`SMOKE FAILED: ${message}`);
  process.exit(1);
}

function findTarball(arg) {
  if (!arg) fail('pass a tarball path or a directory containing one');
  const resolved = path.resolve(arg);
  if (!existsSync(resolved)) fail(`not found: ${resolved}`);
  if (statSync(resolved).isFile()) return resolved;
  const tgz = readdirSync(resolved).find((f) => f.endsWith('.tgz'));
  if (!tgz) fail(`no .tgz in ${resolved}`);
  return path.join(resolved, tgz);
}

function run(cmd, args, cwd) {
  return spawnSync(cmd, args, { cwd, encoding: 'utf8', shell: WIN });
}

function mustRun(cmd, args, cwd) {
  const r = run(cmd, args, cwd);
  if (r.status !== 0) fail(`${cmd} ${args.join(' ')}\n${r.stdout}\n${r.stderr}`);
  return r.stdout;
}

const SPEC = `
import { test, expect } from '@playwright/test';
test('passes', () => { expect(1).toBe(1); });
test('assertion mismatch', () => { expect('Welcome').toBe('Welcome back'); });
test('skipped with reason', () => {
  test.skip(true, 'Blocked by JIRA-1: backend not ready');
});
test('flaky', ({}, info) => { expect(info.retry).toBeGreaterThan(0); });
`;

function makeProject(root, name, esm, tarball) {
  const dir = path.join(root, name);
  mkdirSync(path.join(dir, 'tests'), { recursive: true });
  writeFileSync(
    path.join(dir, 'package.json'),
    JSON.stringify({ name, private: true, ...(esm ? { type: 'module' } : {}) }),
  );
  writeFileSync(path.join(dir, 'tests', 'a.spec.ts'), SPEC);
  const reporter = `[${JSON.stringify(PKG)}, { outputDir: 'rca-report', git: { enabled: false } }]`;
  writeFileSync(
    path.join(dir, esm ? 'playwright.config.ts' : 'playwright.config.js'),
    esm
      ? `import { defineConfig } from '@playwright/test';\nexport default defineConfig({ testDir: './tests', retries: 1, reporter: [['list'], ${reporter}] });\n`
      : `const { defineConfig } = require('@playwright/test');\nmodule.exports = defineConfig({ testDir: './tests', retries: 1, reporter: [['list'], ${reporter}] });\n`,
  );
  mustRun(
    NPM,
    ['install', '--no-audit', '--no-fund', `@playwright/test@${PW_VERSION}`, tarball],
    dir,
  );
  return dir;
}

function check(label, condition) {
  if (!condition) fail(label);
  console.log(`  ok  ${label}`);
}

const tarball = findTarball(process.argv[2]);
const root = mkdtempSync(path.join(os.tmpdir(), 'rca-smoke-'));
console.log(`Node ${process.version} | Playwright ${PW_VERSION} | ${tarball}`);

for (const esm of [true, false]) {
  const kind = esm ? 'ESM' : 'CJS';
  console.log(`\n${kind} project`);
  const dir = makeProject(root, kind.toLowerCase(), esm, tarball);

  // One test fails on purpose, so Playwright exits with 1 — the reporter must not change that.
  const r = run(NPM, ['exec', '--no', '--', 'playwright', 'test'], dir);
  check('playwright exits 1 (reporter does not alter the exit code)', r.status === 1);
  check('no "[rca]" warnings printed', !/\[rca\]/.test(`${r.stdout}${r.stderr}`));

  const out = path.join(dir, 'rca-report');
  for (const f of ['index.html', 'rca-report.json', 'summary.md', 'history.json']) {
    check(`writes ${f}`, existsSync(path.join(out, f)));
  }
  check('writes ai-context/all.md', existsSync(path.join(out, 'ai-context', 'all.md')));

  const report = JSON.parse(readFileSync(path.join(out, 'rca-report.json'), 'utf8'));
  check('report has schemaVersion', typeof report.schemaVersion === 'number');
  check('failure and skip are grouped', report.groups.length >= 2);
  check(
    'flaky test is reported as flaky',
    report.groups.some((g) => g.category === 'flaky'),
  );

  const cli = run(
    NPM,
    [
      'exec',
      '--no',
      '--',
      'playwright-rca',
      'build',
      '--input',
      'rca-report/rca-report.json',
      '--out',
      'rebuilt',
    ],
    dir,
  );
  check(
    'CLI `playwright-rca build` works',
    cli.status === 0 && existsSync(path.join(dir, 'rebuilt', 'index.html')),
  );
}

console.log('\nSMOKE OK');
