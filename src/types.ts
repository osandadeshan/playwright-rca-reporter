/** Version of the JSON output schema. Bump on breaking changes. */
export const SCHEMA_VERSION = 1;

export type TestOutcome = 'expected' | 'unexpected' | 'flaky' | 'skipped';
export type AttemptStatus = 'passed' | 'failed' | 'timedOut' | 'skipped' | 'interrupted';
export type Severity = 'low' | 'medium' | 'high' | 'critical';
export type Category = 'failure' | 'skipped' | 'flaky';

/** A trimmed, ANSI-free error from a single attempt. */
export interface NormalizedError {
  message: string;
  stack?: string;
  /** Location of the failing line, project-relative. */
  location?: { file: string; line: number; column: number };
  /** Source snippet provided by Playwright (ANSI stripped). */
  snippet?: string;
}

export interface NormalizedAttachment {
  name: string;
  contentType: string;
  /** Path on disk (never inline bodies). */
  path?: string;
}

export interface NormalizedAnnotation {
  type: string;
  description?: string;
}

/** One execution attempt (a retry is a separate attempt). */
export interface NormalizedAttempt {
  retry: number;
  status: AttemptStatus;
  duration: number;
  errors: NormalizedError[];
  attachments: NormalizedAttachment[];
  stdout: string;
  stderr: string;
}

/** A test with its final outcome, final-attempt details and attempt history. */
export interface NormalizedTest {
  /** Stable id from Playwright (`test.id`). */
  id: string;
  title: string;
  /** Describe blocks plus title, without project / file entries. */
  titlePath: string[];
  file: string;
  line: number;
  column: number;
  project: string;
  tags: string[];
  outcome: TestOutcome;
  annotations: NormalizedAnnotation[];
  /** Playwright's `expectedStatus` for the test (`skipped` for skip / fixme). */
  expectedStatus: string;
  timeout: number;
  retries: number;
  /** Final attempt; absent when the test never ran. */
  final?: NormalizedAttempt;
  /** Earlier attempts, oldest first. */
  history: NormalizedAttempt[];
  /** Name of a failing hook if it can be derived from the error. */
  failedHook?: string;
}

export interface RunEnvironment {
  playwrightVersion?: string;
  node: string;
  os: string;
  baseURL?: string;
  projects: string[];
  workers: number;
  branch?: string;
  commit?: string;
  ci: boolean;
}

export interface RunTotals {
  total: number;
  passed: number;
  failed: number;
  skipped: number;
  flaky: number;
}

/** Raw run data produced by the collector (M1). */
export interface RunData {
  schemaVersion: number;
  startedAt: string;
  durationMs: number;
  status: string;
  environment: RunEnvironment;
  totals: RunTotals;
  tests: NormalizedTest[];
  /** Global errors reported through `onError`. */
  globalErrors: NormalizedError[];
}

/** A regex given as a string (compiled case-insensitively) or a `RegExp`. */
export type Pattern = string | RegExp;

/** Everything a rule can inspect. Computed once per test. */
export interface MatchContext {
  test: NormalizedTest;
  /** Error messages of the relevant attempt (final, or last failed attempt for flaky tests). */
  message: string;
  /** Source snippets of those errors. */
  snippet: string;
  stack: string;
  /** Status of the final attempt. */
  status?: AttemptStatus;
  /** First URL found in the error text. */
  url?: string;
}

/**
 * Conditions of a rule. Every provided condition must hold (AND);
 * entries within an array are alternatives (OR).
 */
export interface RuleMatch {
  /** Tested against error messages only (never against source snippets). */
  messageRegex?: Pattern[];
  /** Tested against Playwright's source snippet around the failing line. */
  snippetRegex?: Pattern[];
  stackRegex?: Pattern[];
  /** Annotation type on the test, e.g. `skip`, `fixme`. */
  annotation?: string;
  /** Require the annotation to have / lack a description (reason). */
  annotationDescription?: 'present' | 'absent';
  /** Tested against the annotation description. */
  annotationDescriptionRegex?: Pattern[];
  /** Status of the final attempt. */
  /** Final attempt status; `none` matches tests that never ran (no attempts). */
  status?: Array<AttemptStatus | 'none'>;
  /** Test outcome. Defaults by category: failure -> unexpected, skipped -> skipped, flaky -> flaky. */
  outcome?: TestOutcome[];
  /** Tested against the first URL found in the error text. */
  urlPattern?: Pattern;
  /** `true`: a hook failed; `string[]`: one of these hooks failed. */
  hook?: boolean | string[];
  /** Escape hatch for code configs (not JSON-serializable). */
  custom?: (ctx: MatchContext) => boolean;
}

/** What identifies "the same" root cause within a rule. */
/**
 * - `error`: normalized first error line plus locator / URL / status signals
 * - `locator`: the failing locator (falls back to `error` when none was found)
 * - `skip-reason`, `file`, `status`: for skipped tests
 */
export type FingerprintSource = 'error' | 'locator' | 'skip-reason' | 'file' | 'status';

export type Confidence = 'high' | 'medium' | 'low';

/** A data-driven classification rule. Rules are evaluated in order; the first match wins. */
/** Refines a rule's `reason` label when the error message matches (first match wins). */
export interface ReasonRule {
  label: string;
  messageRegex: Pattern[];
}

export interface Rule {
  id: string;
  /** Execution status bucket: `failure`, `skipped` or `flaky`. */
  category: Category;
  /** Failure-reason category shown in the report's "Category" column, e.g. "Locator change". Defaults to `name`. */
  reason?: string;
  /** Message-based refinements of `reason` (e.g. text vs count vs state for assertion failures). */
  reasons?: ReasonRule[];
  name: string;
  description: string;
  match: RuleMatch;
  severity: Severity;
  fixHint: string;
  owner?: string;
  /** @default "high" */
  confidence?: Confidence;
  /** @default "error" */
  fingerprint?: FingerprintSource;
}

/** Signals extracted from the error text; used for fingerprints and AI context. */
export interface Signals {
  locator?: string;
  /** URL with query / hash removed and numeric / uuid segments replaced by `:id`. */
  urlPath?: string;
  httpStatus?: string;
}

export interface Classification {
  rule: Rule;
  /** Failure-reason category (see `Rule.reason`). */
  reason: string;
  confidence: Confidence;
  fingerprint: string;
  signals: Signals;
  /** Short human-readable specifics (locator, URL, hook, skip reason). */
  detail?: string;
  sampleError?: string;
}

/** A root-cause group. Every problematic test belongs to exactly one group. */
export interface Group {
  id: string;
  /** 1-based rank, by affected-test count descending. */
  number: number;
  ruleId: string;
  /** Failure-reason category ("Locator change", "Text change", ...). */
  reason: string;
  category: Category;
  name: string;
  description: string;
  severity: Severity;
  fixHint: string;
  confidence: Confidence;
  owner?: string;
  detail?: string;
  fingerprint: string;
  sampleError?: string;
  signals: Signals;
  tests: NormalizedTest[];
}
