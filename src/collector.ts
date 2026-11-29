import type {
  FullResult,
  Suite,
  TestCase,
  TestError,
  TestResult,
  TestStep,
} from '@playwright/test/reporter';
import { stripAnsi, toPosix, truncate } from './text.js';
import type {
  AttemptStatus,
  NormalizedAnnotation,
  NormalizedAttachment,
  NormalizedAttempt,
  NormalizedError,
  NormalizedTest,
  RunTotals,
} from './types.js';

const MAX_MESSAGE = 4000;
const MAX_STACK = 3000;
const MAX_SNIPPET = 2000;
const MAX_STDIO = 2000;

const HOOK_PATTERN =
  /\b(beforeAll|beforeEach|afterAll|afterEach)\b(?:"|')? hook|while running "(beforeAll|beforeEach|afterAll|afterEach)" hook/;

/** Converts an absolute path to a path relative to `rootDir` (POSIX separators). */
export function relativePath(file: string, rootDir: string): string {
  const posixFile = toPosix(file);
  const posixRoot = toPosix(rootDir).replace(/\/+$/, '');
  return posixRoot && posixFile.startsWith(`${posixRoot}/`)
    ? posixFile.slice(posixRoot.length + 1)
    : posixFile;
}

/** Trims and normalizes a Playwright `TestError` (ANSI stripped, size capped). */
export function normalizeError(error: TestError, rootDir: string): NormalizedError {
  const out: NormalizedError = {
    message: truncate(stripAnsi(error.message ?? error.value ?? 'Unknown error'), MAX_MESSAGE),
  };
  if (error.stack) out.stack = truncate(stripAnsi(error.stack), MAX_STACK);
  if (error.location) {
    out.location = {
      file: relativePath(error.location.file, rootDir),
      line: error.location.line,
      column: error.location.column,
    };
  }
  if (error.snippet) out.snippet = truncate(stripAnsi(error.snippet), MAX_SNIPPET);
  return out;
}

function stdioToString(chunks: ReadonlyArray<string | Buffer>): string {
  return truncate(stripAnsi(chunks.map((c) => c.toString()).join('')), MAX_STDIO);
}

/** Normalizes one attempt. */
export function normalizeAttempt(result: TestResult, rootDir: string): NormalizedAttempt {
  const attachments: NormalizedAttachment[] = result.attachments.map((a) => {
    const att: NormalizedAttachment = { name: a.name, contentType: a.contentType };
    if (a.path) att.path = relativePath(a.path, rootDir);
    return att;
  });
  return {
    retry: result.retry,
    status: result.status as AttemptStatus,
    duration: result.duration,
    errors: result.errors.map((e) => normalizeError(e, rootDir)),
    attachments,
    stdout: stdioToString(result.stdout),
    stderr: stdioToString(result.stderr),
  };
}

const HOOK_TITLE = /\b(beforeAll|beforeEach|afterAll|afterEach)\b/i;

/** Depth-first search for the deepest failing `hook` step (documented `TestStep` API). */
function findFailingHookStep(steps: ReadonlyArray<TestStep>): TestStep | undefined {
  for (const step of steps) {
    if (step.category !== 'hook') continue; // hooks only nest inside hook steps
    const inner = findFailingHookStep(step.steps ?? []);
    if (inner) return inner;
    if (step.error) return step;
  }
  return undefined;
}

const firstLine = (text: string): string => stripAnsi(text).split('\n')[0]?.trim() ?? '';

/**
 * Detects which hook failed. Primary signal: a failing `hook` step in `result.steps`, accepted
 * only if its error is the attempt's first error (so a test failure is never attributed to a
 * hook that merely failed afterwards). Fallback: hook wording in the error text, which
 * Playwright uses for hook timeouts.
 */
export function detectFailedHook(
  errors: NormalizedError[],
  steps: ReadonlyArray<TestStep> = [],
): string | undefined {
  const hookStep = findFailingHookStep(steps);
  const first = errors[0];
  if (
    hookStep?.error &&
    first &&
    firstLine(hookStep.error.message ?? '') === firstLine(first.message)
  ) {
    const named = HOOK_TITLE.exec(hookStep.title);
    return named ? (named[1] as string) : hookStep.title.toLowerCase();
  }
  for (const e of errors) {
    const m = HOOK_PATTERN.exec(`${e.message}\n${e.stack ?? ''}`);
    if (m) return m[1] ?? m[2];
  }
  return undefined;
}

/**
 * `test.annotations` is supported on every Playwright >= 1.40; `result.annotations`
 * only on newer versions, so we use the test-level list.
 */
function normalizeAnnotations(test: TestCase): NormalizedAnnotation[] {
  return test.annotations.map((a) => {
    const n: NormalizedAnnotation = { type: a.type };
    if (a.description !== undefined) n.description = a.description;
    return n;
  });
}

/** Strips the root / project / file entries from `titlePath()`. */
function describePath(test: TestCase): string[] {
  const full = test.titlePath();
  return full.length >= 3 ? full.slice(3) : [test.title];
}

/** Normalizes a single `TestCase` using only its final state (call from `onEnd`). */
export function normalizeTest(test: TestCase, rootDir: string): NormalizedTest {
  const results = test.results;
  const last = results.length > 0 ? results[results.length - 1] : undefined;
  const final = last ? normalizeAttempt(last, rootDir) : undefined;
  const history = results.slice(0, -1).map((r) => normalizeAttempt(r, rootDir));
  const tags = (test as { tags?: string[] }).tags ?? [];
  const out: NormalizedTest = {
    id: test.id,
    title: test.title,
    titlePath: describePath(test),
    file: relativePath(test.location.file, rootDir),
    line: test.location.line,
    column: test.location.column,
    project: test.parent.project()?.name ?? '',
    tags,
    outcome: test.outcome(),
    annotations: normalizeAnnotations(test),
    expectedStatus: test.expectedStatus,
    timeout: test.timeout,
    retries: test.retries,
    history,
  };
  if (final) {
    out.final = final;
    const hook = detectFailedHook(final.errors, last?.steps ?? []);
    if (hook) out.failedHook = hook;
  }
  return out;
}

/** Normalizes every test in the suite. Never throws for an individual test. */
export function collectTests(suite: Suite, rootDir: string): NormalizedTest[] {
  const tests: NormalizedTest[] = [];
  for (const test of suite.allTests()) {
    try {
      tests.push(normalizeTest(test, rootDir));
    } catch (err) {
      process.stderr.write(`[rca] failed to normalize "${test.title}": ${String(err)}\n`);
    }
  }
  return tests;
}

/** Computes totals from final outcomes (never from per-attempt events). */
export function computeTotals(tests: NormalizedTest[]): RunTotals {
  const totals: RunTotals = { total: tests.length, passed: 0, failed: 0, skipped: 0, flaky: 0 };
  for (const t of tests) {
    if (t.outcome === 'expected') totals.passed++;
    else if (t.outcome === 'unexpected') totals.failed++;
    else if (t.outcome === 'flaky') totals.flaky++;
    else totals.skipped++;
  }
  return totals;
}

/** Re-exported for convenience in the reporter. */
export type { FullResult };
