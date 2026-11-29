import { describe, expect, it } from 'vitest';
import {
  collectTests,
  computeTotals,
  detectFailedHook,
  normalizeError,
  relativePath,
} from '../../src/collector.js';
import { stripAnsi, slugify, escapeHtml, truncate } from '../../src/text.js';
import { fakeSuite, fakeTest } from '../helpers/fakes.js';

const ROOT = '/repo';

describe('text utils', () => {
  it('strips ANSI colour codes', () => {
    expect(stripAnsi('\u001b[31mError\u001b[39m: \u001b[2mexpected\u001b[22m')).toBe(
      'Error: expected',
    );
  });
  it('truncates with a marker', () => {
    expect(truncate('a'.repeat(100), 40)).toMatch(/…\[truncated\]$/);
    expect(truncate('short', 40)).toBe('short');
  });
  it('slugifies and escapes', () => {
    expect(slugify('Locator not found / selector changed!')).toBe(
      'locator-not-found-selector-changed',
    );
    expect(escapeHtml(`<img src=x onerror="a('b')">&`)).toBe(
      '&lt;img src=x onerror=&quot;a(&#39;b&#39;)&quot;&gt;&amp;',
    );
  });
});

describe('relativePath', () => {
  it('relativizes POSIX and Windows paths', () => {
    expect(relativePath('/repo/tests/a.spec.ts', '/repo')).toBe('tests/a.spec.ts');
    expect(relativePath('C:\\repo\\tests\\a.spec.ts', 'C:\\repo')).toBe('tests/a.spec.ts');
  });
});

describe('normalizeError', () => {
  it('strips ANSI and relativizes location', () => {
    const e = normalizeError(
      {
        message: '\u001b[31mTimeout\u001b[39m 5000ms',
        location: { file: '/repo/tests/a.spec.ts', line: 3, column: 1 },
      },
      ROOT,
    );
    expect(e.message).toBe('Timeout 5000ms');
    expect(e.location?.file).toBe('tests/a.spec.ts');
  });
});

describe('detectFailedHook', () => {
  it('finds the hook from Playwright timeout text', () => {
    expect(
      detectFailedHook([
        { message: 'Test timeout of 30000ms exceeded while running "beforeEach" hook.' },
      ]),
    ).toBe('beforeEach');
  });
  it('returns undefined for ordinary errors', () => {
    expect(detectFailedHook([{ message: 'expect(received).toBe(expected)' }])).toBeUndefined();
  });
});

describe('collectTests / computeTotals', () => {
  it('uses the final attempt and keeps earlier attempts as history', () => {
    const t = fakeTest({
      outcome: 'unexpected',
      results: [
        { status: 'failed', retry: 0, errors: [{ message: 'first' }] },
        { status: 'failed', retry: 1, errors: [{ message: 'second' }] },
      ],
    });
    const [n] = collectTests(fakeSuite([t]), ROOT);
    expect(n?.final?.errors[0]?.message).toBe('second');
    expect(n?.history).toHaveLength(1);
    expect(n?.history[0]?.errors[0]?.message).toBe('first');
    expect(n?.titlePath).toEqual(['works']);
    expect(n?.file).toBe('tests/a.spec.ts');
  });

  it('counts a retried-then-passed test as flaky, not failed', () => {
    const tests = collectTests(
      fakeSuite([
        fakeTest({ id: '1', outcome: 'expected' }),
        fakeTest({
          id: '2',
          outcome: 'flaky',
          results: [{ status: 'failed' }, { status: 'passed', retry: 1 }],
        }),
        fakeTest({ id: '3', outcome: 'unexpected', results: [{ status: 'timedOut' }] }),
        fakeTest({ id: '4', outcome: 'skipped', results: [{ status: 'skipped' }] }),
      ]),
      ROOT,
    );
    expect(computeTotals(tests)).toEqual({ total: 4, passed: 1, failed: 1, skipped: 1, flaky: 1 });
  });

  it('handles tests that never ran (no results)', () => {
    const t = fakeTest({ outcome: 'skipped', results: [] });
    const [n] = collectTests(fakeSuite([t]), ROOT);
    expect(n?.final).toBeUndefined();
  });

  it('keeps describe path and annotations', () => {
    const t = fakeTest({
      describes: ['Checkout', 'Coupons'],
      title: 'applies code',
      annotations: [{ type: 'skip', description: 'JIRA-12' }],
    });
    const [n] = collectTests(fakeSuite([t]), ROOT);
    expect(n?.titlePath).toEqual(['Checkout', 'Coupons', 'applies code']);
    expect(n?.annotations).toEqual([{ type: 'skip', description: 'JIRA-12' }]);
  });
});

describe('detectFailedHook via TestResult.steps (real Playwright step tree)', () => {
  const beforeEachFailure = [
    {
      category: 'hook',
      title: 'Before Hooks',
      error: { message: 'TimeoutError: locator.click: Timeout 1500ms exceeded.' },
      steps: [
        {
          category: 'hook',
          title: 'beforeEach hook',
          error: { message: 'TimeoutError: locator.click: Timeout 1500ms exceeded.\nCall log:' },
          steps: [{ category: 'fixture', title: 'Fixture "page"', steps: [] }],
        },
      ],
    },
    { category: 'hook', title: 'After Hooks', steps: [] },
  ] as unknown as Parameters<typeof detectFailedHook>[1];

  it('finds the failing hook by name', () => {
    const errors = [
      {
        message:
          'TimeoutError: locator.click: Timeout 1500ms exceeded.\nCall log:\n  - waiting for x',
      },
    ];
    expect(detectFailedHook(errors, beforeEachFailure)).toBe('beforeEach');
  });

  it('does not blame a hook when the test body failed first', () => {
    const afterEachFailed = [
      {
        category: 'hook',
        title: 'After Hooks',
        error: { message: 'cleanup failed' },
        steps: [
          {
            category: 'hook',
            title: 'afterEach hook',
            error: { message: 'cleanup failed' },
            steps: [],
          },
        ],
      },
    ] as unknown as Parameters<typeof detectFailedHook>[1];
    expect(
      detectFailedHook(
        [{ message: 'Error: expect(locator).toBeVisible() failed' }, { message: 'cleanup failed' }],
        afterEachFailed,
      ),
    ).toBeUndefined();
  });

  it('ignores steps without errors and falls back to error text', () => {
    const clean = [{ category: 'hook', title: 'Before Hooks', steps: [] }] as unknown as Parameters<
      typeof detectFailedHook
    >[1];
    expect(detectFailedHook([{ message: 'Error: boom' }], clean)).toBeUndefined();
    expect(
      detectFailedHook(
        [{ message: 'Test timeout of 30000ms exceeded while running "beforeAll" hook.' }],
        clean,
      ),
    ).toBe('beforeAll');
  });

  it('collectTests wires steps through to failedHook', () => {
    const t = fakeTest({
      outcome: 'unexpected',
      results: [
        {
          status: 'failed',
          errors: [{ message: 'TimeoutError: locator.click: Timeout 1500ms exceeded.\nCall log:' }],
          steps: beforeEachFailure as never,
        },
      ],
    });
    expect(collectTests(fakeSuite([t]), ROOT)[0]?.failedHook).toBe('beforeEach');
  });
});
