import type {
  AttemptStatus,
  NormalizedAttempt,
  NormalizedTest,
  TestOutcome,
} from '../../src/types.js';

export interface SampleInit {
  message?: string;
  snippet?: string;
  stack?: string;
  outcome?: TestOutcome;
  status?: AttemptStatus;
  /** Set to `null` for tests that never ran. */
  hook?: string;
  annotations?: Array<{ type: string; description?: string }>;
  file?: string;
  line?: number;
  title?: string;
  describes?: string[];
  project?: string;
  /** Earlier failing attempts (messages), for flaky tests. */
  historyMessages?: string[];
  neverRan?: boolean;
  id?: string;
  tags?: string[];
}

function attempt(
  retry: number,
  status: AttemptStatus,
  message?: string,
  snippet?: string,
  stack?: string,
): NormalizedAttempt {
  const err =
    message === undefined
      ? []
      : [{ message, ...(snippet ? { snippet } : {}), ...(stack ? { stack } : {}) }];
  return { retry, status, duration: 100, errors: err, attachments: [], stdout: '', stderr: '' };
}

/** Builds a NormalizedTest for classifier tests. */
export function sample(init: SampleInit = {}): NormalizedTest {
  const outcome = init.outcome ?? 'unexpected';
  const status: AttemptStatus =
    init.status ?? (outcome === 'skipped' ? 'skipped' : outcome === 'flaky' ? 'passed' : 'failed');
  const title = init.title ?? 'does something';
  const t: NormalizedTest = {
    id:
      init.id ??
      `${init.file ?? 'tests/a.spec.ts'}:${init.line ?? 10}:${title}:${init.project ?? 'chromium'}`,
    title,
    titlePath: [...(init.describes ?? []), title],
    file: init.file ?? 'tests/a.spec.ts',
    line: init.line ?? 10,
    column: 5,
    project: init.project ?? 'chromium',
    tags: init.tags ?? [],
    outcome,
    annotations: init.annotations ?? [],
    expectedStatus: outcome === 'skipped' ? 'skipped' : 'passed',
    timeout: 30000,
    retries: 0,
    history: (init.historyMessages ?? []).map((m, i) => attempt(i, 'failed', m)),
  };
  if (!init.neverRan)
    t.final = attempt(t.history.length, status, init.message, init.snippet, init.stack);
  if (init.hook) t.failedHook = init.hook;
  return t;
}
