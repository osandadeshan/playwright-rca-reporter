import type { Suite, TestCase, TestError, TestResult } from '@playwright/test/reporter';

export interface FakeResultInit {
  status?: TestResult['status'];
  retry?: number;
  duration?: number;
  errors?: Partial<TestError>[];
  stdout?: string[];
  steps?: Array<{
    title: string;
    category: string;
    error?: { message: string };
    steps?: unknown[];
  }>;
}

export interface FakeTestInit {
  id?: string;
  title?: string;
  describes?: string[];
  file?: string;
  line?: number;
  project?: string;
  outcome?: ReturnType<TestCase['outcome']>;
  expectedStatus?: TestCase['expectedStatus'];
  annotations?: Array<{ type: string; description?: string }>;
  tags?: string[];
  results?: FakeResultInit[];
}

export function fakeResult(init: FakeResultInit = {}): TestResult {
  return {
    status: init.status ?? 'passed',
    retry: init.retry ?? 0,
    duration: init.duration ?? 10,
    errors: (init.errors ?? []).map((e) => ({ message: 'err', ...e })),
    attachments: [],
    steps: init.steps ?? [],
    stdout: init.stdout ?? [],
    stderr: [],
  } as unknown as TestResult;
}

export function fakeTest(init: FakeTestInit = {}): TestCase {
  const project = init.project ?? 'chromium';
  const file = init.file ?? '/repo/tests/a.spec.ts';
  const title = init.title ?? 'works';
  return {
    id: init.id ?? `${file}:${title}`,
    title,
    titlePath: () => ['', project, 'a.spec.ts', ...(init.describes ?? []), title],
    location: { file, line: init.line ?? 7, column: 3 },
    parent: { project: () => ({ name: project }) },
    outcome: () => init.outcome ?? 'expected',
    expectedStatus: init.expectedStatus ?? 'passed',
    annotations: init.annotations ?? [],
    tags: init.tags ?? [],
    timeout: 30000,
    retries: 0,
    results: (init.results ?? [{}]).map(fakeResult),
  } as unknown as TestCase;
}

export function fakeSuite(tests: TestCase[]): Suite {
  return { allTests: () => tests } as unknown as Suite;
}
