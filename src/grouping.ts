import { createHash } from 'node:crypto';
import { Classifier } from './classifier.js';
import type { Category, Group, NormalizedTest, Rule, Classification, Severity } from './types.js';

const SEVERITY_RANK: Record<Severity, number> = { critical: 3, high: 2, medium: 1, low: 0 };

export interface GroupingOptions {
  includeFlaky?: boolean;
  includeSkipped?: boolean;
  /** Rules to use; defaults to the built-in rules. */
  rules?: Rule[];
}

/** Whether a test needs a root-cause entry (failed, skipped or flaky). */
export function isProblem(test: NormalizedTest): boolean {
  return test.outcome !== 'expected';
}

function shortHash(input: string): string {
  return createHash('sha1').update(input).digest('hex').slice(0, 8);
}

/**
 * Groups failed / skipped / flaky tests by (rule, fingerprint).
 * Every problematic test lands in exactly one group. Output order is deterministic:
 * affected-test count desc, then severity desc, then name, then fingerprint.
 */
export function groupTests(tests: NormalizedTest[], options: GroupingOptions = {}): Group[] {
  const classifier = new Classifier(options.rules);
  const includeFlaky = options.includeFlaky ?? true;
  const includeSkipped = options.includeSkipped ?? true;
  const groups = new Map<string, Group>();

  for (const test of tests) {
    if (!isProblem(test)) continue;
    let c: Classification;
    try {
      c = classifier.classify(test);
    } catch {
      continue;
    }
    const category: Category = c.rule.category;
    if (category === 'flaky' && !includeFlaky) continue;
    if (category === 'skipped' && !includeSkipped) continue;

    const key = c.fingerprint;
    let g = groups.get(key);
    if (!g) {
      g = {
        id: `${c.rule.id}-${shortHash(key)}`,
        number: 0,
        ruleId: c.rule.id,
        reason: c.reason,
        category,
        name: c.rule.name,
        description: c.rule.description,
        severity: c.rule.severity,
        fixHint: c.rule.fixHint,
        confidence: c.confidence,
        fingerprint: key,
        signals: c.signals,
        tests: [],
      };
      if (c.rule.owner) g.owner = c.rule.owner;
      if (c.detail) g.detail = c.detail;
      if (c.sampleError) g.sampleError = c.sampleError;
      groups.set(key, g);
    }
    g.tests.push(test);
  }

  const sorted = [...groups.values()].sort(
    (a, b) =>
      b.tests.length - a.tests.length ||
      SEVERITY_RANK[b.severity] - SEVERITY_RANK[a.severity] ||
      a.name.localeCompare(b.name) ||
      a.fingerprint.localeCompare(b.fingerprint),
  );
  sorted.forEach((g, i) => {
    g.number = i + 1;
    g.tests.sort(
      (a, b) =>
        a.file.localeCompare(b.file) || a.line - b.line || a.project.localeCompare(b.project),
    );
  });
  return sorted;
}

export interface GroupSummary {
  rootCauses: number;
  problemTests: number;
  /** Failed tests placed in a group other than "Uncategorized", as a percentage. */
  explainedPercent: number;
}

/** Summary numbers for the report header. */
export function summarizeGroups(groups: Group[]): GroupSummary {
  const failureGroups = groups.filter((g) => g.category === 'failure');
  const total = failureGroups.reduce((n, g) => n + g.tests.length, 0);
  const explained = failureGroups
    .filter((g) => g.ruleId !== 'uncategorized')
    .reduce((n, g) => n + g.tests.length, 0);
  return {
    rootCauses: groups.length,
    problemTests: groups.reduce((n, g) => n + g.tests.length, 0),
    explainedPercent: total === 0 ? 100 : Math.round((explained / total) * 100),
  };
}
