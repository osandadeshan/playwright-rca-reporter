import { describe, expect, it } from 'vitest';
import { classifyTest } from '../../src/classifier.js';
import { defaultRules } from '../../src/rules/default-rules.js';
import { sample, type SampleInit } from '../helpers/builders.js';

interface Case {
  name: string;
  expected: string;
  /** Expected failure-reason category (defaults to not checked). */
  reason?: string;
  init: SampleInit;
}

/** Realistic Playwright error strings, ANSI already stripped by the collector. */
const CORPUS: Case[] = [
  // --- locator-not-found
  {
    name: 'toBeVisible, element not found',
    expected: 'locator-not-found',
    init: {
      message:
        "Error: expect(locator).toBeVisible() failed\n\nLocator: getByRole('button', { name: 'Submit order' })\nExpected: visible\nReceived: <element(s) not found>\nTimeout: 5000ms\n\nCall log:\n  - Expect \"toBeVisible\" with timeout 5000ms\n  - waiting for getByRole('button', { name: 'Submit order' })\n",
    },
  },
  {
    name: 'click timeout never resolving locator',
    expected: 'locator-not-found',
    init: {
      message:
        "TimeoutError: locator.click: Timeout 30000ms exceeded.\nCall log:\n  - waiting for locator('#checkout-btn')\n",
    },
  },
  {
    name: 'toHaveText on missing element',
    expected: 'locator-not-found',
    init: {
      message:
        'Error: expect(locator).toHaveText(expected) failed\n\nLocator: locator(\'.price\')\nExpected string: "$10"\nReceived: <element(s) not found>\nTimeout: 5000ms',
    },
  },
  // --- ambiguous-locator
  {
    name: 'strict mode on expect',
    expected: 'ambiguous-locator',
    init: {
      message:
        "Error: expect.toBeVisible: Error: strict mode violation: getByRole('link', { name: 'Home' }) resolved to 2 elements:\n    1) <a href=\"/\">Home</a> aka getByRole('link', { name: 'Home' }).first()\n    2) <a href=\"/home\">Home</a>",
    },
  },
  {
    name: 'strict mode on click',
    expected: 'ambiguous-locator',
    init: {
      message:
        "Error: locator.click: Error: strict mode violation: locator('button') resolved to 5 elements:\n    1) <button>Save</button>",
    },
  },
  // --- assertion-mismatch
  {
    name: 'toHaveText mismatch',
    expected: 'assertion-mismatch',
    reason: 'Text change',
    init: {
      message:
        'Error: expect(locator).toHaveText(expected) failed\n\nLocator: getByTestId(\'total\')\nExpected string: "Total: $42.00"\nReceived string: "Total: $45.00"\nTimeout: 5000ms',
    },
  },
  {
    name: 'toBe numbers',
    expected: 'assertion-mismatch',
    init: {
      message:
        'Error: expect(received).toBe(expected) // Object.is equality\n\nExpected: 3\nReceived: 2',
    },
  },
  {
    name: 'toHaveCount mismatch',
    expected: 'assertion-mismatch',
    reason: 'Count change',
    init: {
      message:
        "Error: expect(locator).toHaveCount(expected) failed\n\nLocator: locator('.row')\nExpected: 10\nReceived: 8\nTimeout: 5000ms",
    },
  },
  {
    name: 'toBeVisible but hidden',
    expected: 'assertion-mismatch',
    reason: 'Element state change',
    init: {
      message:
        "Error: expect(locator).toBeVisible() failed\n\nLocator: getByText('Welcome')\nExpected: visible\nReceived: hidden\nTimeout: 5000ms\n\nCall log:\n  - waiting for getByText('Welcome')\n  -   locator resolved to <h1 hidden>Welcome</h1>\n",
    },
  },
  {
    name: 'toEqual object mismatch',
    expected: 'assertion-mismatch',
    init: {
      message:
        'Error: expect(received).toEqual(expected) // deep equality\n\n- Expected  - 1\n+ Received  + 1\n\n  Object {\n-   "status": "paid",\n+   "status": "pending",\n  }',
    },
  },
  // --- more specific assertion rules
  {
    name: 'toContainText mismatch',
    expected: 'assertion-mismatch',
    reason: 'Text change',
    init: {
      message:
        'Error: expect(locator).toContainText(expected) failed\n\nLocator: locator(\'h1\')\nExpected substring: "Welcome back"\nReceived string: "Welcome"\nTimeout: 5000ms',
    },
  },
  {
    name: 'not.toHaveText mismatch',
    expected: 'assertion-mismatch',
    reason: 'Text change',
    init: {
      message:
        'Error: expect(locator).not.toHaveText(expected) failed\n\nLocator: getByTestId(\'msg\')\nExpected string: "Error"\nReceived string: "Error"',
    },
  },
  {
    name: 'toHaveTitle mismatch',
    expected: 'assertion-mismatch',
    reason: 'Text change',
    init: {
      message:
        'Error: expect(page).toHaveTitle(expected) failed\n\nExpected string: "Dashboard"\nReceived string: "Sign in"\nTimeout: 5000ms',
    },
  },
  {
    name: 'toHaveCount with zero',
    expected: 'assertion-mismatch',
    reason: 'Count change',
    init: {
      message:
        "Error: expect(locator).toHaveCount(expected) failed\n\nLocator: getByRole('listitem')\nExpected: 3\nReceived: 0\nTimeout: 5000ms",
    },
  },
  {
    name: 'toHaveValue mismatch',
    expected: 'assertion-mismatch',
    reason: 'Attribute / value change',
    init: {
      message:
        'Error: expect(locator).toHaveValue(expected) failed\n\nLocator: getByLabel(\'Email\')\nExpected string: "a@b.c"\nReceived string: ""\nTimeout: 5000ms',
    },
  },
  {
    name: 'toHaveClass mismatch',
    expected: 'assertion-mismatch',
    reason: 'Attribute / value change',
    init: {
      message:
        'Error: expect(locator).toHaveClass(expected) failed\n\nLocator: locator(\'#nav\')\nExpected pattern: /active/\nReceived string: "nav"',
    },
  },
  {
    name: 'toBeDisabled but enabled',
    expected: 'assertion-mismatch',
    reason: 'Element state change',
    init: {
      message:
        "Error: expect(locator).toBeDisabled() failed\n\nLocator: getByRole('button', { name: 'Pay' })\nExpected: disabled\nReceived: enabled\nTimeout: 5000ms",
    },
  },
  {
    name: 'toBeChecked mismatch',
    expected: 'assertion-mismatch',
    reason: 'Element state change',
    init: {
      message:
        "Error: expect(locator).toBeChecked() failed\n\nLocator: getByLabel('Remember me')\nExpected: checked\nReceived: unchecked\nTimeout: 5000ms",
    },
  },
  {
    name: 'toHaveURL mismatch',
    expected: 'assertion-mismatch',
    reason: 'URL change',
    init: {
      message:
        'Error: expect(page).toHaveURL(expected) failed\n\nExpected pattern: /\\/orders$/\nReceived string:  "https://app.test/home"\nTimeout: 5000ms',
    },
  },
  {
    name: 'toHaveURL string mismatch',
    expected: 'assertion-mismatch',
    reason: 'URL change',
    init: {
      message:
        'Error: expect(page).toHaveURL(expected) failed\n\nExpected string: "https://app.test/cart"\nReceived string: "https://app.test/"',
    },
  },
  // --- timeout-navigation
  {
    name: 'goto timeout',
    expected: 'timeout-navigation',
    init: {
      message:
        'TimeoutError: page.goto: Timeout 30000ms exceeded.\nCall log:\n  - navigating to "https://app.example.com/dashboard", waiting until "load"\n',
    },
  },
  {
    name: 'waitForURL timeout',
    expected: 'timeout-navigation',
    init: {
      message:
        'Error: page.waitForURL: Timeout 10000ms exceeded.\n=========================== logs ===========================\nwaiting for navigation until "load"\n  navigated to "https://app.example.com/login"',
    },
  },
  {
    name: 'waitForResponse timeout',
    expected: 'timeout-navigation',
    init: {
      message:
        'TimeoutError: page.waitForResponse: Timeout 30000ms exceeded while waiting for event "response"',
    },
  },
  // --- timeout-action
  {
    name: 'test timeout',
    expected: 'timeout-action',
    init: { message: 'Error: Test timeout of 30000ms exceeded.', status: 'timedOut' },
  },
  {
    name: 'waitForFunction timeout',
    expected: 'timeout-action',
    init: {
      message: 'TimeoutError: page.waitForFunction: Timeout 15000ms exceeded.',
      status: 'timedOut',
    },
  },
  // --- element-not-actionable
  {
    name: 'disabled button',
    expected: 'element-not-actionable',
    init: {
      message:
        "TimeoutError: locator.click: Timeout 30000ms exceeded.\nCall log:\n  - waiting for getByRole('button', { name: 'Save' })\n  -   locator resolved to <button disabled>Save</button>\n  - attempting click action\n  -   waiting for element to be visible, enabled and stable\n  -   element is not enabled\n  - retrying click action\n",
    },
  },
  {
    name: 'overlay intercepts pointer events',
    expected: 'element-not-actionable',
    init: {
      message:
        'TimeoutError: locator.click: Timeout 30000ms exceeded.\nCall log:\n  - attempting click action\n  -   <div class="modal-backdrop"></div> intercepts pointer events\n  - retrying click action',
    },
  },
  {
    name: 'detached element',
    expected: 'element-not-actionable',
    init: { message: 'Error: locator.fill: Error: element was detached from the DOM, retrying' },
  },
  // --- api-network
  {
    name: 'toBeOK 500',
    expected: 'api-network',
    init: {
      message:
        'Error: expect(received).toBeOK()\n\nExpected: ok = true\nReceived: ok = false\nStatus: 500 Internal Server Error',
    },
  },
  {
    name: 'status code mismatch',
    expected: 'api-network',
    init: {
      message:
        'Error: expect(received).toBe(expected) // Object.is equality\n\nExpected: 200\nReceived: 500',
      snippet: '> 12 | expect(response.status()).toBe(200);',
    },
  },
  {
    name: 'connection refused',
    expected: 'api-network',
    init: { message: 'Error: page.goto: net::ERR_CONNECTION_REFUSED at http://localhost:3000/' },
  },
  {
    name: 'ECONNREFUSED on API request',
    expected: 'api-network',
    init: { message: 'Error: apiRequestContext.get: connect ECONNREFUSED 127.0.0.1:8080' },
  },
  // --- auth-session
  {
    name: 'redirected to login',
    expected: 'auth-session',
    init: {
      message:
        'Error: expect(page).toHaveURL(expected) failed\n\nExpected pattern: /dashboard/\nReceived string:  "https://app.example.com/login?redirect=%2Fdashboard"\nTimeout: 5000ms',
    },
  },
  {
    name: '401 from API',
    expected: 'auth-session',
    init: {
      message:
        'Error: expect(received).toBeOK()\n\nExpected: ok = true\nReceived: ok = false\nStatus: 401 Unauthorized',
    },
  },
  {
    name: 'missing storageState',
    expected: 'auth-session',
    init: {
      message:
        "Error: browser.newContext: ENOENT: no such file or directory, open '.auth/user.json'\n  storageState: .auth/user.json",
    },
  },
  {
    name: 'session expired',
    expected: 'auth-session',
    init: { message: 'Error: Session expired. Please log in again.' },
  },
  // --- test-data
  {
    name: 'duplicate key',
    expected: 'test-data',
    init: { message: 'error: duplicate key value violates unique constraint "users_email_key"' },
  },
  {
    name: 'already exists',
    expected: 'test-data',
    init: { message: 'Error: A user with this email already exists' },
  },
  {
    name: 'missing seed record',
    expected: 'test-data',
    init: { message: 'Error: No user found with id 4821' },
  },
  // --- environment
  {
    name: 'DNS failure',
    expected: 'environment',
    init: {
      message: 'Error: page.goto: net::ERR_NAME_NOT_RESOLVED at https://staging.example.com/',
    },
  },
  {
    name: 'certificate error',
    expected: 'environment',
    init: {
      message: 'Error: page.goto: net::ERR_CERT_AUTHORITY_INVALID at https://staging.example.com/',
    },
  },
  {
    name: 'target closed',
    expected: 'environment',
    init: {
      message: 'Error: browserContext.newPage: Target page, context or browser has been closed',
    },
  },
  {
    name: 'page crashed',
    expected: 'environment',
    init: { message: 'Error: page.click: Page crashed' },
  },
  // --- hook-failure
  {
    name: 'beforeEach timeout',
    expected: 'hook-failure',
    init: {
      message: 'Error: Test timeout of 30000ms exceeded while running "beforeEach" hook.',
      hook: 'beforeEach',
      status: 'timedOut',
    },
  },
  {
    name: 'beforeAll locator failure',
    expected: 'hook-failure',
    init: {
      message:
        "Error: locator.click: Timeout 30000ms exceeded.\nCall log:\n  - waiting for locator('#login')",
      hook: 'beforeAll',
    },
  },
  {
    name: 'fixture failure',
    expected: 'hook-failure-fixture',
    init: { message: 'Error: Fixture "authenticatedPage" failed: could not create user' },
  },
  {
    name: 'global setup failure',
    expected: 'hook-failure-fixture',
    init: { message: 'Error: Error in global setup: seed script exited with code 1' },
  },
  // --- snapshot-mismatch
  {
    name: 'toHaveScreenshot diff',
    expected: 'snapshot-mismatch',
    init: {
      message:
        'Error: expect(page).toHaveScreenshot(expected) failed\n\n  12345 pixels (ratio 0.05 of all image pixels) are different.\n\n  Snapshot: home.png',
    },
  },
  {
    name: 'missing snapshot',
    expected: 'snapshot-mismatch',
    init: {
      message:
        "Error: A snapshot doesn't exist at /repo/tests/a.spec.ts-snapshots/home-chromium-darwin.png, writing actual.",
    },
  },
  {
    name: 'size mismatch',
    expected: 'snapshot-mismatch',
    init: {
      message:
        'Error: Screenshot comparison failed:\n\n  Expected an image 1280px by 720px, received 1280px by 800px.',
    },
  },
  // --- test-code-error
  {
    name: 'undefined property',
    expected: 'test-code-error',
    init: { message: "TypeError: Cannot read properties of undefined (reading 'click')" },
  },
  {
    name: 'reference error',
    expected: 'test-code-error',
    init: { message: 'ReferenceError: loginPage is not defined' },
  },
  {
    name: 'missing module',
    expected: 'test-code-error',
    init: {
      message:
        "Error: Cannot find module '../pages/login.page'\nRequire stack:\n- /repo/tests/a.spec.ts",
    },
  },
  // --- skipped
  {
    name: 'fixme',
    expected: 'skip-fixme',
    init: {
      outcome: 'skipped',
      annotations: [{ type: 'fixme', description: 'JIRA-77 checkout redesign' }],
    },
  },
  {
    name: 'fixme no reason',
    expected: 'skip-fixme',
    init: { outcome: 'skipped', annotations: [{ type: 'fixme' }] },
  },
  {
    name: 'skip with ticket',
    expected: 'skip-with-reason',
    init: {
      outcome: 'skipped',
      annotations: [{ type: 'skip', description: 'Blocked by JIRA-4521' }],
    },
  },
  {
    name: 'skip with note',
    expected: 'skip-with-reason',
    init: {
      outcome: 'skipped',
      annotations: [{ type: 'skip', description: 'Backend not ready, see QA-88' }],
    },
  },
  {
    name: 'skip without reason',
    expected: 'skip-no-reason',
    init: { outcome: 'skipped', annotations: [{ type: 'skip' }] },
  },
  {
    name: 'skip empty reason',
    expected: 'skip-no-reason',
    init: { outcome: 'skipped', annotations: [{ type: 'skip', description: '  ' }] },
  },
  {
    name: 'skip on browser',
    expected: 'skip-conditional',
    init: {
      outcome: 'skipped',
      annotations: [{ type: 'skip', description: 'Only runs on chromium' }],
    },
  },
  {
    name: 'skip on feature flag',
    expected: 'skip-conditional',
    init: {
      outcome: 'skipped',
      annotations: [
        { type: 'skip', description: 'Feature flag NEW_CHECKOUT is disabled in staging' },
      ],
    },
  },
  {
    name: 'not run (dependency)',
    expected: 'skip-not-run',
    init: { outcome: 'skipped', neverRan: true },
  },
  {
    name: 'interrupted',
    expected: 'skip-not-run',
    init: { outcome: 'unexpected', status: 'interrupted' },
  },
  // --- flaky
  {
    name: 'flaky retry pass',
    expected: 'flaky',
    init: {
      outcome: 'flaky',
      historyMessages: ["Error: expect(locator).toBeVisible() failed\n\nLocator: getByText('Hi')"],
    },
  },
  {
    name: 'flaky timeouts',
    expected: 'flaky',
    init: { outcome: 'flaky', historyMessages: ['Error: Test timeout of 30000ms exceeded.'] },
  },
  // --- REAL strings captured from Playwright 1.65.1 (examples/esm) ---
  {
    name: 'real: toBeVisible, element(s) not found (new wording)',
    expected: 'locator-not-found',
    init: {
      message:
        "Error: expect(locator).toBeVisible() failed\n\nLocator: getByTestId('buy-btn')\nExpected: visible\nTimeout: 1000ms\nError: element(s) not found\n\nCall log:\n  - Expect \"toBeVisible\" getByTestId('buy-btn') with timeout 1000ms\n  - waiting for getByTestId('buy-btn')\n",
    },
  },
  {
    name: 'real: click on a missing button',
    expected: 'locator-not-found',
    init: {
      message:
        "TimeoutError: locator.click: Timeout 1500ms exceeded.\nCall log:\n  - waiting for getByRole('button', { name: 'Log in' })\n",
    },
  },
  {
    name: 'real: click on a disabled button',
    expected: 'element-not-actionable',
    init: {
      message:
        "TimeoutError: locator.click: Timeout 1500ms exceeded.\nCall log:\n  - waiting for getByRole('button', { name: 'Save' })\n    - locator resolved to <button disabled>Save</button>\n  - attempting click action\n    2 × waiting for element to be visible, enabled and stable\n      - element is not enabled\n    - retrying click action\n    - waiting 20ms\n",
    },
  },
  {
    name: 'real: DNS failure with call log (not a timeout)',
    expected: 'environment',
    init: {
      message:
        'Error: page.goto: net::ERR_NAME_NOT_RESOLVED at https://staging.app.test/\nCall log:\n  - navigating to "https://staging.app.test/", waiting until "load"\n',
    },
  },
  {
    name: 'real: connection refused with call log (not a timeout)',
    expected: 'api-network',
    init: {
      message:
        'Error: page.goto: net::ERR_CONNECTION_REFUSED at https://api.app.test/health\nCall log:\n  - navigating to "https://api.app.test/health", waiting until "load"\n',
    },
  },
  {
    name: 'real: goto timeout',
    expected: 'timeout-navigation',
    init: {
      message:
        'TimeoutError: page.goto: Timeout 3000ms exceeded.\nCall log:\n  - navigating to "https://app.test/slow", waiting until "load"\n',
      status: 'timedOut',
    },
  },
  {
    name: 'real: toMatchSnapshot text diff',
    expected: 'snapshot-mismatch',
    init: {
      message:
        'Error: expect(string).toMatchSnapshot(expected) failed\n\n  @@ -1,1 +1,1 @@\n  -Welcome\n  +Shop\n\n\n  Snapshot: greeting.txt\n',
    },
  },
  {
    name: 'real: status code assertion',
    expected: 'api-network',
    init: {
      message:
        'Error: expect(received).toBe(expected) // Object.is equality\n\nExpected: 200\nReceived: 500',
    },
  },
  {
    name: 'real: test timeout',
    expected: 'timeout-action',
    init: { message: 'Test timeout of 1500ms exceeded.', status: 'timedOut' },
  },

  // --- uncategorized
  {
    name: 'unknown error',
    expected: 'uncategorized',
    init: { message: 'Error: Something nobody anticipated happened' },
  },
  { name: 'empty error', expected: 'uncategorized', init: { message: '' } },
];

describe('default rules - accuracy corpus', () => {
  it.each(CORPUS)('$name -> $expected', ({ expected, init }) => {
    expect(classifyTest(sample(init)).rule.id).toBe(expected);
  });

  it('classifies 100% of the labelled corpus correctly', () => {
    const wrong = CORPUS.filter((c) => classifyTest(sample(c.init)).rule.id !== c.expected);
    const accuracy = (CORPUS.length - wrong.length) / CORPUS.length;
    expect(wrong.map((w) => w.name)).toEqual([]);
    expect(accuracy).toBe(1);
  });

  it('assigns the expected failure-reason category', () => {
    for (const c of CORPUS.filter((x) => x.reason !== undefined)) {
      expect(classifyTest(sample(c.init)).reason, c.name).toBe(c.reason);
    }
  });

  it('gives every default rule a reason category', () => {
    for (const r of defaultRules) expect(r.reason, r.id).toBeTruthy();
  });

  it('has at least two samples for every default rule', () => {
    for (const rule of defaultRules) {
      const n = CORPUS.filter((c) => c.expected === rule.id).length;
      expect(n, `rule "${rule.id}" has ${n} sample(s)`).toBeGreaterThanOrEqual(2);
    }
  });

  it('has unique rule ids and well-formed regexes', () => {
    const ids = defaultRules.map((r) => r.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const r of defaultRules) {
      for (const p of [
        ...(r.match.messageRegex ?? []),
        ...(r.match.snippetRegex ?? []),
        ...(r.match.stackRegex ?? []),
      ]) {
        expect(() => new RegExp(p, 'im')).not.toThrow();
      }
    }
  });
});
