import { mkdtempSync, readFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import {
  buildSummaryMarkdown,
  buildWebhookText,
  evaluateThresholds,
  postWebhook,
  writeGithubSummary,
  type FetchLike,
} from '../../src/ci.js';
import { computeTotals } from '../../src/collector.js';
import { DEFAULT_CONFIG } from '../../src/config.js';
import { groupTests } from '../../src/grouping.js';
import { buildReport } from '../../src/report.js';
import { SCHEMA_VERSION, type RunData } from '../../src/types.js';
import { sample } from '../helpers/builders.js';

const loc = (l: string): string =>
  `Error: expect(locator).toBeVisible() failed\n\nLocator: ${l}\nReceived: <element(s) not found>\n  token=SuperSecretValue1`;

function report(
  tests = [
    sample({ id: '1', message: loc('a'), tags: ['@critical'] }),
    sample({ id: '2', message: loc('a') }),
    sample({ id: '3', message: 'Error: ???' }),
    sample({ id: '4', outcome: 'skipped', annotations: [{ type: 'skip' }] }),
    sample({
      id: '5',
      outcome: 'skipped',
      annotations: [{ type: 'skip', description: 'Blocked by JIRA-12 and ABC-7' }],
      file: 'tests/b.spec.ts',
    }),
  ],
) {
  const run: RunData = {
    schemaVersion: SCHEMA_VERSION,
    startedAt: '2025-01-01T00:00:00Z',
    durationMs: 1000,
    status: 'failed',
    environment: {
      node: 'v20',
      os: 'linux',
      projects: ['chromium'],
      workers: 1,
      ci: true,
      branch: 'main',
    },
    totals: computeTotals(tests),
    tests,
    globalErrors: [],
  };
  return buildReport(run, groupTests(tests), 'RCA');
}

describe('report extras', () => {
  it('extracts ticket ids from skip reasons and computes impact by tag', () => {
    const r = report();
    expect(r.groups.find((g) => g.ruleId === 'skip-with-reason')?.tickets).toEqual([
      'ABC-7',
      'JIRA-12',
    ]);
    expect(r.groups.find((g) => g.ruleId === 'locator-not-found')?.impact).toBe(3 + 1);
  });
});

describe('summary / webhook text', () => {
  it('renders a table with top causes and never leaks error text', () => {
    const md = buildSummaryMarkdown(report());
    expect(md).toContain(
      '| # | Execution status | Category | Root cause | Tests | Severity | Trend |',
    );
    expect(md).toContain('Locator not found / selector changed');
    expect(md).toContain('| failure | Locator change |');
    expect(md).not.toContain('SuperSecretValue1');
    expect(buildWebhookText(report())).not.toContain('SuperSecretValue1');
    expect(buildWebhookText(report())).toContain('branch: main');
  });
  it('handles an all-green run and limits rows', () => {
    expect(buildSummaryMarkdown(report([]))).toContain('No failed, skipped or flaky tests.');
    expect(buildSummaryMarkdown(report(), 1)).toContain('more root causes');
  });
  it('escapes pipes in table cells', () => {
    const r = report();
    r.groups[0]!.name = 'a | b';
    expect(buildSummaryMarkdown(r)).toContain('a \\| b');
  });
});

describe('GitHub step summary', () => {
  it('appends only when enabled and the env var exists', () => {
    const file = path.join(mkdtempSync(path.join(os.tmpdir(), 'rca-gh-')), 'summary.md');
    expect(writeGithubSummary(report(), 'auto', {})).toBe(false);
    expect(writeGithubSummary(report(), false, { GITHUB_STEP_SUMMARY: file })).toBe(false);
    expect(writeGithubSummary(report(), 'auto', { GITHUB_STEP_SUMMARY: file })).toBe(true);
    expect(readFileSync(file, 'utf8')).toContain('## RCA');
  });
});

describe('postWebhook', () => {
  const ci = { ...DEFAULT_CONFIG.ci, webhookUrl: 'https://hooks.example.com/x' };
  const ok: FetchLike = vi.fn(async () => ({ ok: true, status: 200 }));

  it('posts a {text} payload', async () => {
    const f = vi.fn(ok);
    expect(await postWebhook(report(), ci, {}, f)).toBeUndefined();
    expect(f).toHaveBeenCalledOnce();
    const [url, init] = f.mock.calls[0]!;
    expect(url).toBe('https://hooks.example.com/x');
    expect(JSON.parse(init.body)).toHaveProperty('text');
  });
  it('reads the URL from RCA_WEBHOOK_URL and sends nothing when unset', async () => {
    const f = vi.fn(ok);
    await postWebhook(
      report(),
      DEFAULT_CONFIG.ci,
      { RCA_WEBHOOK_URL: 'https://h.example.com/y' },
      f,
    );
    expect(f).toHaveBeenCalledOnce();
    f.mockClear();
    expect(await postWebhook(report(), DEFAULT_CONFIG.ci, {}, f)).toBeUndefined();
    expect(f).not.toHaveBeenCalled();
  });
  it('skips successful runs unless webhookOn=always', async () => {
    const f = vi.fn(ok);
    await postWebhook(report([]), ci, {}, f);
    expect(f).not.toHaveBeenCalled();
    await postWebhook(report([]), { ...ci, webhookOn: 'always' }, {}, f);
    expect(f).toHaveBeenCalledOnce();
  });
  it('never throws: reports HTTP errors, network errors and bad URLs', async () => {
    expect(await postWebhook(report(), ci, {}, async () => ({ ok: false, status: 500 }))).toContain(
      'HTTP 500',
    );
    expect(
      await postWebhook(report(), ci, {}, async () => {
        throw new Error('ECONNRESET');
      }),
    ).toContain('ECONNRESET');
    expect(
      await postWebhook(report(), { ...ci, webhookUrl: 'file:///etc/passwd' }, {}, ok),
    ).toContain('http(s)');
    expect(await postWebhook(report(), ci, {}, undefined as unknown as FetchLike)).toContain(
      'fetch',
    );
  });
});

describe('thresholds', () => {
  it('reports only configured, breached limits', () => {
    const r = report();
    expect(evaluateThresholds(r, {})).toEqual([]);
    expect(
      evaluateThresholds(r, {
        maxFailed: 3,
        maxUncategorized: 1,
        maxSkippedWithoutReason: 1,
        minExplainedPercent: 50,
      }),
    ).toEqual([]);
    const breaches = evaluateThresholds(r, {
      maxFailed: 2,
      maxUncategorized: 0,
      maxSkippedWithoutReason: 0,
      minExplainedPercent: 90,
      maxNewRootCauses: 0,
    });
    expect(breaches).toHaveLength(4);
    expect(breaches.join('\n')).toMatch(/failed tests: 3 > allowed 2/);
    expect(breaches.join('\n')).toMatch(/uncategorized failures: 1 > allowed 0/);
    expect(breaches.join('\n')).toMatch(/skipped without a reason/);
    expect(breaches.join('\n')).toMatch(/explained: 67% < required 90%/);
  });
});
