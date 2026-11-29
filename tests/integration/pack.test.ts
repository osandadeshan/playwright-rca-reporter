import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const ROOT = path.resolve(import.meta.dirname, '../..');
const NPM = process.platform === 'win32' ? 'npm.cmd' : 'npm';
const PKG = '@maxsoftlk/playwright-rca-reporter';
const PW_VERSION = process.env.PW_VERSION ?? 'latest';

const SPEC = `
import { test, expect } from '@playwright/test';
test('passes', () => { expect(1).toBe(1); });
test('assertion mismatch', () => { expect('Welcome').toBe('Welcome back'); });
test('skipped with reason', () => {
  test.skip(true, 'Blocked by JIRA-1: backend not ready');
});
test('flaky', ({}, info) => { expect(info.retry).toBeGreaterThan(0); });
`;

let work: string;
let tarball: string;
let packedFiles: string[] = [];

function sh(cmd: string, args: string[], cwd: string): string {
  const r = spawnSync(cmd, args, { cwd, encoding: 'utf8', shell: process.platform === 'win32' });
  if (r.status !== 0) throw new Error(`${cmd} ${args.join(' ')} failed:\n${r.stdout}\n${r.stderr}`);
  return r.stdout;
}

function makeProject(name: string, esm: boolean): string {
  const dir = path.join(work, name);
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
  sh(NPM, ['install', '--no-audit', '--no-fund', `@playwright/test@${PW_VERSION}`, tarball], dir);
  return dir;
}

beforeAll(() => {
  work = mkdtempSync(path.join(os.tmpdir(), 'rca-int-'));
  const out = sh(NPM, ['pack', '--json', '--pack-destination', work], ROOT);
  const info = JSON.parse(out) as Array<{ filename: string; files: Array<{ path: string }> }>;
  tarball = path.join(work, info[0]!.filename);
  packedFiles = info[0]!.files.map((f) => f.path);
});

afterAll(() => {
  // Temp dir is left for post-mortem inspection; the OS cleans it up.
});

describe('packed tarball', () => {
  it('is small and ships only the whitelisted files', () => {
    expect(statSync(tarball).size).toBeLessThan(200 * 1024);
    for (const f of packedFiles) {
      expect(f).toMatch(/^(dist\/|package\.json$|README\.md$|LICENSE$|CHANGELOG\.md$)/);
    }
    expect(packedFiles).toContain('dist/index.js');
    expect(packedFiles).toContain('dist/index.cjs');
    expect(packedFiles).toContain('dist/cli.js');
    expect(packedFiles.some((f) => f.startsWith('src/') || f.startsWith('tests/'))).toBe(false);
  });

  for (const esm of [true, false]) {
    it(`loads by package name and writes every output (${esm ? 'ESM' : 'CJS'} project)`, () => {
      const dir = makeProject(esm ? 'esm' : 'cjs', esm);
      const r = spawnSync(NPM, ['exec', '--no', '--', 'playwright', 'test'], {
        cwd: dir,
        encoding: 'utf8',
        shell: process.platform === 'win32',
      });
      // The run has a failing test, so Playwright exits 1; the reporter must not change that.
      expect(r.status).toBe(1);
      const outDir = path.join(dir, 'rca-report');
      for (const f of ['index.html', 'rca-report.json', 'summary.md', 'ai-context/all.md']) {
        expect(existsSync(path.join(outDir, f)), f).toBe(true);
      }
      const json = JSON.parse(readFileSync(path.join(outDir, 'rca-report.json'), 'utf8')) as {
        groups: Array<{ ruleId: string }>;
      };
      const rules = json.groups.map((g) => g.ruleId);
      expect(rules).toEqual(
        expect.arrayContaining(['assertion-mismatch', 'skip-with-reason', 'flaky']),
      );
    });
  }

  it('exposes a working CLI binary', () => {
    const dir = path.join(work, 'esm');
    const bin = path.join(dir, 'node_modules', '.bin', 'playwright-rca');
    expect(existsSync(bin) || existsSync(`${bin}.cmd`)).toBe(true);
    const out = execFileSync(
      process.execPath,
      [
        path.join(dir, 'node_modules', ...PKG.split('/'), 'dist', 'cli.js'),
        'build',
        '--input',
        'rca-report/rca-report.json',
        '--out',
        'rebuilt',
      ],
      { cwd: dir, encoding: 'utf8' },
    );
    expect(out).toContain('root causes');
    expect(existsSync(path.join(dir, 'rebuilt', 'index.html'))).toBe(true);
  });
});
