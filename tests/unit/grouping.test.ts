import { describe, expect, it } from 'vitest';
import {
  Classifier,
  buildContext,
  classifyTest,
  extractSignals,
  mergeRules,
  normalizeLine,
  normalizeUrl,
} from '../../src/classifier.js';
import { groupTests, isProblem, summarizeGroups } from '../../src/grouping.js';
import { defaultRules } from '../../src/rules/default-rules.js';
import type { Rule } from '../../src/types.js';
import { sample } from '../helpers/builders.js';

const locatorMsg = (loc: string, n = 5000): string =>
  `Error: expect(locator).toBeVisible() failed\n\nLocator: ${loc}\nExpected: visible\nReceived: <element(s) not found>\nTimeout: ${n}ms`;

describe('fingerprints', () => {
  it('normalizes volatile values', () => {
    expect(
      normalizeLine(
        'Expected "Order 123" at 2024-05-01T10:00:00Z id 3f2504e0-4f89-41d3-9a0c-0305e82c3301',
      ),
    ).toBe('Expected <str> at <ts> id <uuid>');
  });
  it('normalizes URLs', () => {
    expect(normalizeUrl('https://x.io/api/users/42/orders?page=2#top')).toBe(
      'https://x.io/api/users/:id/orders',
    );
    expect(normalizeUrl('https://x.io/o/3f2504e0-4f89-41d3-9a0c-0305e82c3301')).toBe(
      'https://x.io/o/:id',
    );
  });
  it('extracts locator, url and status', () => {
    const s = extractSignals(
      buildContext(
        sample({
          message:
            "Error: expect(locator).toBeVisible() failed\n\nLocator: getByTestId('buy')\nReceived: 503 Service Unavailable at https://x.io/api/cart/9",
        }),
      ),
    );
    expect(s.locator).toBe("getByTestId('buy')");
    expect(s.urlPath).toBe('https://x.io/api/cart/:id');
    expect(s.httpStatus).toBe('503');
  });
});

describe('locator-based grouping (real Playwright 1.65 strings)', () => {
  const expectFailure =
    "Error: expect(locator).toBeVisible() failed\n\nLocator: getByTestId('buy-btn')\nExpected: visible\nTimeout: 1000ms\nError: element(s) not found\n\nCall log:\n  - waiting for getByTestId('buy-btn')\n";
  const clickTimeout =
    "TimeoutError: locator.click: Timeout 1500ms exceeded.\nCall log:\n  - waiting for getByTestId('buy-btn')\n";

  it('puts an expect() failure and a click() timeout on the same locator into one group', () => {
    const groups = groupTests([
      sample({ id: '1', message: expectFailure }),
      sample({ id: '2', message: clickTimeout }),
      sample({ id: '3', message: clickTimeout.replace('buy-btn', 'pay-btn') }),
    ]);
    expect(groups.map((g) => g.tests.length)).toEqual([2, 1]);
    expect(groups.every((g) => g.ruleId === 'locator-not-found')).toBe(true);
  });

  it('falls back to the error fingerprint when no locator can be extracted', () => {
    const groups = groupTests([
      sample({ id: '1', message: 'Error: page.waitForSelector: Timeout 1000ms exceeded.' }),
      sample({ id: '2', message: 'Error: page.waitForSelector: Timeout 5000ms exceeded.' }),
    ]);
    expect(groups).toHaveLength(1);
    expect(groups[0]?.ruleId).toBe('locator-not-found');
  });
});

describe('groupTests', () => {
  it('puts same cause with different timeouts / numbers in one group, different locators apart', () => {
    const groups = groupTests([
      sample({ id: '1', message: locatorMsg("getByTestId('buy')", 5000) }),
      sample({ id: '2', message: locatorMsg("getByTestId('buy')", 10000) }),
      sample({ id: '3', message: locatorMsg("getByTestId('pay')") }),
    ]);
    expect(groups).toHaveLength(2);
    expect(groups[0]?.tests.map((t) => t.id)).toEqual(['1', '2']);
    expect(groups[0]?.detail).toContain("getByTestId('buy')");
  });

  it('puts every problem test in exactly one group; never lists passed tests', () => {
    const tests = [
      sample({ id: 'p', outcome: 'expected' }),
      sample({ id: 'a', message: 'Error: boom' }),
      sample({ id: 'b', outcome: 'skipped', annotations: [{ type: 'skip' }] }),
      sample({ id: 'c', outcome: 'flaky', historyMessages: ['Error: x'] }),
      sample({
        id: 'd',
        outcome: 'unexpected',
        status: 'timedOut',
        message: 'Error: Test timeout of 30000ms exceeded.',
      }),
      sample({ id: 'e', outcome: 'unexpected', status: 'interrupted' }),
      sample({ id: 'f', outcome: 'skipped', neverRan: true }),
    ];
    const groups = groupTests(tests);
    const ids = groups.flatMap((g) => g.tests.map((t) => t.id)).sort();
    expect(ids).toEqual(
      tests
        .filter(isProblem)
        .map((t) => t.id)
        .sort(),
    );
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('keeps retried-then-passed tests out of failure groups', () => {
    const groups = groupTests([sample({ outcome: 'flaky', historyMessages: [locatorMsg('x')] })]);
    expect(groups).toHaveLength(1);
    expect(groups[0]?.category).toBe('flaky');
    expect(groups.some((g) => g.category === 'failure')).toBe(false);
  });

  it('honours includeFlaky / includeSkipped', () => {
    const tests = [
      sample({ id: 'f', outcome: 'flaky', historyMessages: ['Error: x'] }),
      sample({ id: 's', outcome: 'skipped', annotations: [{ type: 'skip' }] }),
      sample({ id: 'x', message: 'Error: boom' }),
    ];
    const groups = groupTests(tests, { includeFlaky: false, includeSkipped: false });
    expect(groups.flatMap((g) => g.tests.map((t) => t.id))).toEqual(['x']);
  });

  it('ranks by affected-test count, then severity, deterministically', () => {
    const tests = [
      sample({ id: '1', message: 'Error: page.goto: net::ERR_NAME_NOT_RESOLVED at https://a.io/' }),
      sample({ id: '2', message: locatorMsg('a') }),
      sample({ id: '3', message: locatorMsg('a') }),
      sample({
        id: '4',
        message: 'Error: expect(received).toBe(expected)\n\nExpected: 1\nReceived: 2',
      }),
    ];
    const a = groupTests(tests);
    const b = groupTests([...tests].reverse());
    expect(a.map((g) => g.number)).toEqual([1, 2, 3]);
    expect(a[0]?.ruleId).toBe('locator-not-found');
    expect(a[1]?.ruleId).toBe('environment'); // critical beats medium on equal count
    expect(b.map((g) => g.id)).toEqual(a.map((g) => g.id));
  });

  it('groups hook failures by hook, not by downstream test', () => {
    const msg = 'Error: Test timeout of 30000ms exceeded while running "beforeEach" hook.';
    const groups = groupTests([
      sample({ id: '1', file: 'tests/a.spec.ts', message: msg, hook: 'beforeEach' }),
      sample({ id: '2', file: 'tests/b.spec.ts', message: msg, hook: 'beforeEach' }),
    ]);
    expect(groups).toHaveLength(1);
    expect(groups[0]?.ruleId).toBe('hook-failure');
    expect(groups[0]?.tests).toHaveLength(2);
  });

  it('splits skips by reason, and by file when there is no reason', () => {
    const groups = groupTests([
      sample({
        id: '1',
        outcome: 'skipped',
        annotations: [{ type: 'skip', description: 'Blocked by JIRA-1' }],
      }),
      sample({
        id: '2',
        outcome: 'skipped',
        annotations: [{ type: 'skip', description: 'blocked by  jira-1' }],
      }),
      sample({
        id: '3',
        outcome: 'skipped',
        annotations: [{ type: 'skip' }],
        file: 'tests/a.spec.ts',
      }),
      sample({
        id: '4',
        outcome: 'skipped',
        annotations: [{ type: 'skip' }],
        file: 'tests/b.spec.ts',
      }),
    ]);
    expect(groups.map((g) => g.tests.length).sort()).toEqual([1, 1, 2]);
  });

  it('summarizes root causes and explained percentage', () => {
    const groups = groupTests([
      sample({ id: '1', message: locatorMsg('a') }),
      sample({ id: '2', message: 'Error: ???' }),
      sample({ id: '3', outcome: 'skipped', annotations: [{ type: 'skip' }] }),
    ]);
    expect(summarizeGroups(groups)).toEqual({
      rootCauses: 3,
      problemTests: 3,
      explainedPercent: 50,
    });
    expect(summarizeGroups([]).explainedPercent).toBe(100);
  });
});

describe('classifier robustness and extensibility', () => {
  it('uses the last failed attempt for flaky tests', () => {
    const c = classifyTest(
      sample({ outcome: 'flaky', historyMessages: [locatorMsg("getByTestId('x')")] }),
    );
    expect(c.rule.id).toBe('flaky');
    expect(c.signals.locator).toBe("getByTestId('x')");
  });

  it('falls back to uncategorized when custom rules are empty', () => {
    const c = new Classifier([]).classify(sample({ message: 'Error: whatever' }));
    expect(c.rule.id).toBe('uncategorized');
    expect(c.confidence).toBe('low');
  });

  it('does not let a throwing custom rule break classification', () => {
    const bad: Rule = {
      id: 'bad',
      category: 'failure',
      name: 'bad',
      description: '',
      severity: 'low',
      fixHint: '',
      match: {
        custom: () => {
          throw new Error('boom');
        },
      },
    };
    expect(
      new Classifier([bad, ...defaultRules]).classify(sample({ message: locatorMsg('a') })).rule.id,
    ).toBe('locator-not-found');
  });

  it('supports custom rules with priority, RegExp patterns, url and status matchers', () => {
    const custom: Rule = {
      id: 'payment-gateway',
      category: 'failure',
      name: 'Payment gateway down',
      description: 'd',
      severity: 'critical',
      fixHint: 'Check sandbox',
      owner: '@payments',
      match: {
        messageRegex: [/gateway (timeout|unavailable)/i],
        urlPattern: 'pay\\.example\\.com',
        status: ['failed'],
      },
    };
    const rules = mergeRules([custom]);
    expect(rules[0]?.id).toBe('payment-gateway');
    const t = sample({ message: 'Error: 504 Gateway Timeout from https://pay.example.com/charge' });
    expect(new Classifier(rules).classify(t).rule.owner).toBe('@payments');
    expect(new Classifier(defaultRules).classify(t).rule.id).toBe('api-network');
  });

  it('mergeRules: replaces by id, prepends new, override mode, empty input', () => {
    const replacement: Rule = {
      ...(defaultRules.find((r) => r.id === 'flaky') as Rule),
      name: 'Renamed flaky',
    };
    const merged = mergeRules([replacement]);
    expect(merged).toHaveLength(defaultRules.length);
    expect(merged.find((r) => r.id === 'flaky')?.name).toBe('Renamed flaky');
    expect(mergeRules([replacement], 'override')).toHaveLength(1);
    expect(mergeRules(undefined)).toHaveLength(defaultRules.length);
    expect(mergeRules([], 'override')).toEqual([]);
  });

  it('matches by hook name list and annotation description regex', () => {
    const rule: Rule = {
      id: 'r',
      category: 'failure',
      name: 'r',
      description: '',
      severity: 'low',
      fixHint: '',
      match: { hook: ['beforeAll'] },
    };
    const c = new Classifier([rule]);
    expect(c.classify(sample({ message: 'x', hook: 'beforeAll' })).rule.id).toBe('r');
    expect(c.classify(sample({ message: 'x', hook: 'beforeEach' })).rule.id).toBe('uncategorized');
    const noHook: Rule = { ...rule, id: 'nh', match: { hook: false } };
    expect(new Classifier([noHook]).classify(sample({ message: 'x' })).rule.id).toBe('nh');
  });
});

describe('normalizeLine edge cases', () => {
  it('normalizes numbers with units but keeps identifiers', () => {
    expect(normalizeLine('Timeout 1000ms exceeded')).toBe('Timeout <n>ms exceeded');
    expect(normalizeLine('Timeout 5000ms exceeded')).toBe('Timeout <n>ms exceeded');
    expect(normalizeLine('h1 sha256 v2 order_42')).toBe('h1 sha256 v2 order_42');
    expect(normalizeLine('at line 12.5 of 3')).toBe('at line <n> of <n>');
  });
});
