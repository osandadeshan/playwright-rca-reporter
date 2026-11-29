import { describe, expect, it } from 'vitest';
import { classifyTest } from '../../src/classifier.js';
import { computeTotals } from '../../src/collector.js';
import { groupTests } from '../../src/grouping.js';
import { renderHtml } from '../../src/html-renderer.js';
import { buildReport } from '../../src/report.js';
import { SCHEMA_VERSION, type RunData } from '../../src/types.js';
import { sample } from '../helpers/builders.js';

const text = sample({
  id: '1',
  message:
    'Error: expect(locator).toHaveText(expected) failed\n\nExpected string: "a"\nReceived string: "b"',
});
const count = sample({
  id: '2',
  message: 'Error: expect(locator).toHaveCount(expected) failed\n\nExpected: 3\nReceived: 2',
});
const missing = sample({
  id: '3',
  message:
    "TimeoutError: locator.click: Timeout 1500ms exceeded.\nCall log:\n  - waiting for getByTestId('x')",
});

describe('failure-reason category', () => {
  it('is separate from the execution status', () => {
    const c = classifyTest(text);
    expect(c.rule.category).toBe('failure');
    expect(c.reason).toBe('Text change');
    expect(classifyTest(count).reason).toBe('Count change');
    expect(classifyTest(missing).reason).toBe('Locator change');
    expect(classifyTest(sample({ id: '4', message: 'Error: ???' })).reason).toBe('Uncategorized');
  });

  it('uses the rule name when a custom rule has no reason', () => {
    const rule = {
      id: 'x',
      category: 'failure' as const,
      name: 'My rule',
      description: 'd',
      match: { messageRegex: ['boom'] },
      severity: 'low' as const,
      fixHint: 'h',
    };
    expect(classifyTest(sample({ id: '5', message: 'boom' }), [rule]).reason).toBe('My rule');
    expect(
      classifyTest(sample({ id: '5', message: 'boom' }), [{ ...rule, reason: 'Mine' }]).reason,
    ).toBe('Mine');
  });

  it('is rendered as its own column next to Execution Status', () => {
    const tests = [text, count, missing];
    const run: RunData = {
      schemaVersion: SCHEMA_VERSION,
      startedAt: '2025-01-01T00:00:00Z',
      durationMs: 1,
      status: 'failed',
      environment: { node: 'v20', os: 'linux', projects: [], workers: 1, ci: false },
      totals: computeTotals(tests),
      tests,
      globalErrors: [],
    };
    const groups = groupTests(tests);
    expect(groups.map((g) => g.reason).sort()).toEqual([
      'Count change',
      'Locator change',
      'Text change',
    ]);
    const html = renderHtml(buildReport(run, groups, 'T'));
    expect(html).toContain('<th scope="col">Execution Status</th><th scope="col">Category</th>');
    expect(html).toContain('<span class="chip">Text change</span>');
    expect(html).toContain('<option value="Count change">');
  });
});
