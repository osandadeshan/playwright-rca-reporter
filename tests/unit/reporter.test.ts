import { existsSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { FullConfig, FullResult, Suite } from '@playwright/test/reporter';
import { describe, expect, it, vi } from 'vitest';
import RcaReporter from '../../src/index.js';
import { fakeSuite, fakeTest } from '../helpers/fakes.js';

const locatorErr = (l: string): string =>
  `Error: expect(locator).toBeVisible() failed\n\nLocator: ${l}\nExpected: visible\nReceived: <element(s) not found>\nTimeout: 5000ms`;

function pwConfig(rootDir: string): FullConfig {
  return {
    rootDir: path.join(rootDir, 'tests'), // Playwright's rootDir is the *test* directory
    configFile: path.join(rootDir, 'playwright.config.ts'),
    version: '1.49.0',
    workers: 2,
    projects: [{ name: 'chromium', use: { baseURL: 'https://app.example.com' } }],
  } as unknown as FullConfig;
}

function suiteWith(rootDir: string, failing = 2): Suite {
  const file = path.join(rootDir, 'tests/cart.spec.ts');
  const tests = [
    fakeTest({ id: 'ok', file, outcome: 'expected' }),
    ...Array.from({ length: failing }, (_, i) =>
      fakeTest({
        id: `f${i}`,
        file,
        line: 10 + i,
        outcome: 'unexpected',
        expectedStatus: 'passed',
        results: [
          { status: 'failed', retry: 0, errors: [{ message: locatorErr("getByTestId('buy')") }] },
          { status: 'failed', retry: 1, errors: [{ message: locatorErr("getByTestId('buy')") }] },
        ],
      }),
    ),
    fakeTest({
      id: 'sk',
      file,
      outcome: 'skipped',
      expectedStatus: 'skipped',
      annotations: [{ type: 'skip' }],
      results: [{ status: 'skipped' }],
    }),
  ];
  return fakeSuite(tests);
}

const result = (status: FullResult['status'], startTime = new Date()): FullResult => ({
  status,
  startTime,
  duration: 1234,
});

async function run(
  rootDir: string,
  options: ConstructorParameters<typeof RcaReporter>[0],
  status: FullResult['status'] = 'failed',
  failing = 2,
) {
  const r = new RcaReporter({ git: { enabled: false }, ...options });
  r.onBegin(pwConfig(rootDir), suiteWith(rootDir, failing));
  r.onTestEnd();
  return r.onEnd(result(status));
}

const tmp = (): string => mkdtempSync(path.join(os.tmpdir(), 'rca-e2e-'));

describe('RcaReporter', () => {
  it('writes index.html, rca-report.json, summary.md and ai-context/*', async () => {
    const root = tmp();
    const out = await run(root, {});
    expect(out).toBeUndefined();
    const dir = path.join(root, 'rca-report');
    expect(readdirSync(dir).sort()).toEqual([
      'ai-context',
      'history.json',
      'index.html',
      'rca-report.json',
      'summary.md',
    ]);
    const json = JSON.parse(readFileSync(path.join(dir, 'rca-report.json'), 'utf8')) as {
      schemaVersion: number;
      totals: Record<string, number>;
      groups: Array<{ ruleId: string; testIds: string[] }>;
      environment: { baseURL?: string; playwrightVersion?: string };
    };
    expect(json.schemaVersion).toBe(1);
    expect(json.totals).toEqual({ total: 4, passed: 1, failed: 2, skipped: 1, flaky: 0 });
    expect(json.environment).toMatchObject({
      baseURL: 'https://app.example.com',
      playwrightVersion: '1.49.0',
    });
    // retried failures are counted once per test, not once per attempt
    expect(json.groups.find((g) => g.ruleId === 'locator-not-found')?.testIds).toEqual([
      'f0',
      'f1',
    ]);
    expect(readdirSync(path.join(dir, 'ai-context'))).toContain('all.md');
    expect(readFileSync(path.join(dir, 'index.html'), 'utf8')).toContain('Copy all AI contexts');
    expect(new RcaReporter().printsToStdio()).toBe(false);
  });

  it('honours outputDir, aiContext=false and history=false', async () => {
    const root = tmp();
    await run(root, {
      outputDir: 'custom',
      aiContext: false,
      history: { enabled: false, file: 'h.json', keepRuns: 5 },
    });
    expect(readdirSync(path.join(root, 'custom')).sort()).toEqual([
      'index.html',
      'rca-report.json',
      'summary.md',
    ]);
  });

  it('loads rca.config.json and lets inline options win', async () => {
    const root = tmp();
    writeFileSync(
      path.join(root, 'rca.config.json'),
      JSON.stringify({ outputDir: 'from-file', reportTitle: 'From file', aiContext: false }),
    );
    await run(root, { reportTitle: 'Inline wins' });
    const html = readFileSync(path.join(root, 'from-file', 'index.html'), 'utf8');
    expect(html).toContain('<title>Inline wins</title>');
    expect(existsSync(path.join(root, 'from-file', 'ai-context'))).toBe(false);
  });

  it('applies custom rules from the config file', async () => {
    const root = tmp();
    writeFileSync(
      path.join(root, 'rca.config.json'),
      JSON.stringify({
        rules: [
          {
            id: 'cart-ui',
            name: 'Cart UI changed',
            category: 'failure',
            severity: 'high',
            match: { messageRegex: ['getByTestId\\(.buy.\\)'] },
          },
        ],
      }),
    );
    await run(root, {});
    const json = JSON.parse(
      readFileSync(path.join(root, 'rca-report', 'rca-report.json'), 'utf8'),
    ) as { groups: Array<{ ruleId: string }> };
    expect(json.groups[0]?.ruleId).toBe('cart-ui');
  });

  it('tracks trend across two runs (recurring, then fixed)', async () => {
    const root = tmp();
    await run(root, {});
    await new Promise((r) => setTimeout(r, 5)); // distinct startedAt
    await run(root, {}, 'failed', 2);
    let json = JSON.parse(
      readFileSync(path.join(root, 'rca-report', 'rca-report.json'), 'utf8'),
    ) as {
      groups: Array<{ ruleId: string; trend?: { status: string; runsSeen: number } }>;
      trend?: { newCauses: number; recurringCauses: number; fixed: unknown[] };
    };
    expect(json.groups.find((g) => g.ruleId === 'locator-not-found')?.trend).toMatchObject({
      status: 'recurring',
      runsSeen: 2,
    });
    expect(json.trend).toMatchObject({ newCauses: 0, recurringCauses: 2, fixed: [] });
    expect(readFileSync(path.join(root, 'rca-report', 'index.html'), 'utf8')).toContain(
      'Since the previous run (',
    );

    // third run: no failures at all -> both previous causes are "fixed"
    const r = new RcaReporter({ git: { enabled: false } });
    await new Promise((res) => setTimeout(res, 5));
    r.onBegin(pwConfig(root), fakeSuite([fakeTest({ outcome: 'expected' })]));
    await r.onEnd(result('passed'));
    json = JSON.parse(readFileSync(path.join(root, 'rca-report', 'rca-report.json'), 'utf8'));
    expect(json.trend?.fixed).toHaveLength(2);
  });

  describe('exit code', () => {
    it('is untouched by default', async () => {
      expect(await run(tmp(), {}, 'failed')).toBeUndefined();
      expect(await run(tmp(), {}, 'passed', 0)).toBeUndefined();
    });
    it('can be escalated (never relaxed) by opt-in thresholds', async () => {
      const stderr = vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
      try {
        // run "passed" per Playwright, but the data breaches the threshold -> escalate
        expect(await run(tmp(), { thresholds: { maxFailed: 1 } }, 'passed')).toEqual({
          status: 'failed',
        });
        // already failed -> no override needed
        expect(await run(tmp(), { thresholds: { maxFailed: 1 } }, 'failed')).toBeUndefined();
        // within limits -> untouched
        expect(await run(tmp(), { thresholds: { maxFailed: 5 } }, 'passed')).toBeUndefined();
        expect(stderr.mock.calls.join('')).toContain('thresholds exceeded');
      } finally {
        stderr.mockRestore();
      }
    });
  });

  describe('never throws', () => {
    it('survives a suite that explodes', async () => {
      const stderr = vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
      try {
        const r = new RcaReporter();
        r.onBegin(pwConfig(tmp()), {
          allTests: () => {
            throw new Error('suite exploded');
          },
        } as unknown as Suite);
        await expect(r.onEnd(result('failed'))).resolves.toBeUndefined();
      } finally {
        stderr.mockRestore();
      }
    });
    it('survives an unwritable output directory and onEnd without onBegin', async () => {
      const stderr = vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
      try {
        const root = tmp();
        writeFileSync(path.join(root, 'blocked'), 'a file, not a directory');
        await expect(run(root, { outputDir: 'blocked/sub' })).resolves.toBeUndefined();
        expect(stderr.mock.calls.join('')).toContain('reporter failed');
        await expect(new RcaReporter().onEnd(result('failed'))).resolves.toBeUndefined();
        const r = new RcaReporter();
        expect(() => r.onError({ message: 'global boom' })).not.toThrow();
      } finally {
        stderr.mockRestore();
      }
    });
    it('reports bad config files as warnings and still produces the report', async () => {
      const stderr = vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
      try {
        const root = tmp();
        writeFileSync(path.join(root, 'rca.config.json'), '{ broken');
        await run(root, {});
        expect(existsSync(path.join(root, 'rca-report', 'index.html'))).toBe(true);
        expect(stderr.mock.calls.join('')).toContain('failed to load rca.config.json');
      } finally {
        stderr.mockRestore();
      }
    });
  });
});
