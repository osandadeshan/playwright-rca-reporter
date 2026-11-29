import type { Rule } from '../types.js';

/**
 * Default rule set, evaluated top to bottom; the first match wins.
 *
 * Ordering matters:
 * - skip / not-run rules come first (they key off annotations, not error text);
 * - hook failures outrank their downstream symptoms ("cascading root");
 * - specific causes (strict mode, not actionable, locator not found) precede generic
 *   timeouts and assertion mismatches that would otherwise swallow them.
 *
 * String patterns are compiled case-insensitively.
 */
export const defaultRules: Rule[] = [
  // ---- Skipped -----------------------------------------------------------------------
  {
    id: 'skip-fixme',
    reason: 'Known issue (fixme)',
    category: 'skipped',
    name: 'Skipped: test.fixme',
    description:
      'Tests marked with test.fixme() are known-broken and parked. They hide real coverage gaps until fixed.',
    match: { annotation: 'fixme' },
    severity: 'medium',
    fixHint:
      'Fix the underlying issue and remove test.fixme(), or link a ticket and a review date.',
    fingerprint: 'skip-reason',
  },
  {
    id: 'skip-conditional',
    reason: 'Conditional skip',
    category: 'skipped',
    name: 'Skipped: conditional (browser / OS / env / feature flag)',
    description:
      'Skipped at runtime by a condition such as browser, OS, environment or feature flag. Usually intentional, but verify the condition is still valid.',
    match: {
      annotation: 'skip',
      annotationDescription: 'present',
      annotationDescriptionRegex: [
        '\\b(webkit|firefox|chromium|safari|chrome|mobile|windows|macos|mac|linux|darwin|ci)\\b',
        '\\b(only (runs?|on|in|for)|not supported|unsupported|not available|feature[ -]?flag|toggle|env(ironment)?|staging|production)\\b',
      ],
    },
    severity: 'low',
    fixHint:
      'Confirm the skip condition still applies. If the unsupported case now works, remove the condition.',
    fingerprint: 'skip-reason',
  },
  {
    id: 'skip-with-reason',
    reason: 'Skipped (reason given)',
    category: 'skipped',
    name: 'Skipped: test.skip with reason / ticket',
    description:
      'Explicitly skipped with a stated reason or ticket. Track it until the reason is resolved.',
    match: { annotation: 'skip', annotationDescription: 'present' },
    severity: 'medium',
    fixHint: 'Check whether the referenced ticket is resolved; if so, un-skip and fix the test.',
    fingerprint: 'skip-reason',
  },
  {
    id: 'skip-no-reason',
    reason: 'Skipped (no reason)',
    category: 'skipped',
    name: 'Skipped: test.skip without reason',
    description:
      'Skipped with no documented reason, so nobody knows whether it is safe to re-enable. Highest skip-hygiene risk.',
    match: { annotation: 'skip', annotationDescription: 'absent' },
    severity: 'high',
    fixHint:
      'Find out why it was skipped (git blame), add a reason / ticket, or re-enable and fix it.',
    fingerprint: 'file',
  },
  {
    id: 'skip-not-run',
    reason: 'Not run',
    category: 'skipped',
    name: 'Not run: dependency failure, maxFailures or interruption',
    description:
      'The test never ran because a dependency project or setup failed, maxFailures was reached, or the run was interrupted.',
    match: { outcome: ['skipped', 'unexpected'], status: ['none', 'skipped', 'interrupted'] },
    severity: 'medium',
    fixHint:
      'Fix the failing dependency / setup project first (see the other groups), or raise maxFailures.',
    confidence: 'medium',
    fingerprint: 'status',
  },

  // ---- Flaky -------------------------------------------------------------------------
  {
    id: 'flaky',
    reason: 'Flaky / unstable',
    category: 'flaky',
    name: 'Flaky: passed on retry',
    description:
      'Failed at least once but passed on retry. Informational: not counted as a failure, but a quarantine candidate.',
    match: { outcome: ['flaky'] },
    severity: 'low',
    fixHint: 'Look for missing waits, shared state or order dependence; consider quarantining.',
  },

  // ---- Failures (most specific first) -----------------------------------------------
  {
    id: 'hook-failure',
    reason: 'Setup / hook failure',
    category: 'failure',
    name: 'Fixture / hook failure',
    description:
      'A beforeAll / beforeEach / afterEach hook, fixture or global setup failed, so every test depending on it fails. Fix the hook, not the tests.',
    match: {
      hook: true,
    },
    severity: 'critical',
    fixHint: 'Fix the failing hook or fixture; the dependent tests are downstream symptoms.',
  },
  {
    id: 'hook-failure-fixture',
    reason: 'Setup / hook failure',
    category: 'failure',
    name: 'Fixture / hook failure',
    description:
      'A fixture or global setup failed, so every test depending on it fails. Fix the fixture, not the tests.',
    match: {
      messageRegex: ['\\bfixture "[\\w$]+"', '\\bglobal ?setup\\b', '\\bglobal ?teardown\\b'],
    },
    severity: 'critical',
    fixHint:
      'Fix the failing fixture or global setup; the dependent tests are downstream symptoms.',
  },
  {
    id: 'snapshot-mismatch',
    reason: 'Visual change',
    category: 'failure',
    name: 'Visual / snapshot mismatch',
    description:
      'The screenshot or snapshot differs from the stored baseline, or the baseline does not exist.',
    match: {
      messageRegex: [
        'toHaveScreenshot',
        'toMatchSnapshot',
        'Screenshot comparison failed',
        "A snapshot doesn't exist",
        'snapshot[^\\n]*(differ|mismatch)',
      ],
    },
    severity: 'medium',
    fixHint:
      'Review the diff images. If the UI change is intended, update baselines with --update-snapshots; otherwise fix the regression.',
  },
  {
    id: 'ambiguous-locator',
    reason: 'Locator change',
    category: 'failure',
    name: 'Ambiguous locator (strict mode violation)',
    description:
      'A locator now resolves to more than one element, so Playwright strict mode rejects it.',
    match: { messageRegex: ['strict mode violation'] },
    severity: 'high',
    fixHint:
      'Make the locator unique: scope it to a container, add a role / name, or use .first() deliberately.',
    fingerprint: 'locator',
  },
  {
    id: 'element-not-actionable',
    reason: 'Element state / interaction',
    category: 'failure',
    name: 'Element not actionable (not visible / disabled / intercepted / detached)',
    description:
      'The element was found but could not be interacted with: hidden, disabled, covered by another element, or detached while acting.',
    match: {
      messageRegex: [
        'element is not (visible|enabled|stable|editable)',
        'intercepts pointer events',
        'element was detached from the DOM',
        'element is not attached',
        'element is outside of the viewport',
      ],
    },
    severity: 'high',
    fixHint:
      'Wait for the blocking overlay / state to clear, assert visibility first, or fix the flow that leaves the element disabled.',
    fingerprint: 'locator',
  },
  {
    id: 'locator-not-found',
    reason: 'Locator change',
    category: 'failure',
    name: 'Locator not found / selector changed',
    description:
      'No element matched the locator. The UI most likely changed (renamed test id, role, text or structure).',
    match: {
      messageRegex: [
        // Playwright < 1.5x: "Received: <element(s) not found>"; newer: "Error: element(s) not found"
        'element\\(s\\) not found',
        // Action timeout that never resolved the locator (no "resolved to" in the call log).
        'locator\\.\\w+: Timeout[\\s\\S]*waiting for (getBy\\w+|locator|frameLocator)\\((?![\\s\\S]*resolved to)',
        'page\\.waitForSelector: Timeout',
      ],
    },
    severity: 'high',
    fixHint:
      'Inspect the current DOM, update the locator (prefer role / test id), and fix it once in the page object so all tests benefit.',
    fingerprint: 'locator',
  },
  {
    id: 'timeout-navigation',
    reason: 'Navigation / timing',
    category: 'failure',
    name: 'Timeout: navigation / goto / waitForURL / waitForResponse',
    description:
      'A navigation or network wait did not complete in time: slow or unreachable page, or the URL / request changed.',
    match: {
      messageRegex: [
        'page\\.(goto|reload|goBack|goForward|waitForURL|waitForNavigation|waitForLoadState|waitForResponse|waitForRequest): Timeout',
      ],
    },
    severity: 'high',
    fixHint:
      'Check that the target URL / endpoint still exists and the app is up; update waitForURL / waitForResponse matchers if the route changed.',
  },
  {
    id: 'auth-session',
    reason: 'Authentication / session',
    category: 'failure',
    name: 'Authentication / session / storageState',
    description:
      'The test was unauthenticated: expired session or token, missing storageState, or a redirect to login.',
    match: {
      messageRegex: [
        'storageState',
        '\\bsession (has )?(expired|timed out)\\b',
        '(not|un)authenticated',
        '\\b(invalid|expired) (token|credentials|session)\\b',
        '\\b(401|403)\\s+(Unauthorized|Forbidden)\\b',
        '(Status|Received):?\\s*(401|403)\\b',
        'toHaveURL[\\s\\S]*Received[^\\n]*/(login|signin|sign-in|auth)',
      ],
    },
    severity: 'critical',
    fixHint:
      'Regenerate the auth state (setup project), check credentials / token lifetime for this environment, and refresh storageState.',
  },
  {
    id: 'environment',
    reason: 'Environment / infrastructure',
    category: 'failure',
    name: 'Environment / infrastructure',
    description:
      'The environment, not the test, failed: DNS, certificate, browser crash, closed target or resource exhaustion.',
    match: {
      messageRegex: [
        'ERR_NAME_NOT_RESOLVED',
        'ERR_CERT_',
        'ERR_INTERNET_DISCONNECTED',
        'getaddrinfo ENOTFOUND',
        'Target (page, context or browser has been )?closed',
        'browser has been closed',
        '(Page|Target|Browser) crashed',
        'out of memory|ENOMEM|ENOSPC',
        'certificate (has expired|verify failed|is not trusted)',
      ],
    },
    severity: 'critical',
    fixHint:
      'Check the environment / CI runner health (DNS, certs, resources). Re-running should not require test changes.',
  },
  {
    id: 'test-data',
    reason: 'Test data',
    category: 'failure',
    name: 'Test data issue',
    description:
      'Required data is missing, stale or conflicting (duplicate records, missing seed data).',
    match: {
      messageRegex: [
        'duplicate (key|entry)',
        'unique constraint',
        'ER_DUP_ENTRY',
        '\\balready (exists|registered|in use|taken)\\b',
        '\\b(test|fixture|seed) data\\b',
        '\\bno (such )?(user|record|order|product|customer|item)s? (found|exists?)\\b',
      ],
    },
    severity: 'high',
    fixHint:
      'Create unique data per run (random suffix), clean up after tests, or re-seed the environment.',
  },
  {
    id: 'api-network',
    reason: 'API / backend',
    category: 'failure',
    name: 'API / network failure',
    description: 'A backend call returned an error status (4xx / 5xx) or the connection failed.',
    match: {
      messageRegex: [
        'net::ERR_',
        'ECONNREFUSED|ECONNRESET|ETIMEDOUT|EPIPE',
        'socket hang up',
        'Status:?\\s*[45]\\d\\d',
        'Expected:\\s*[23]\\d\\d\\s+Received:\\s*[45]\\d\\d',
        '\\b[45]\\d\\d (Internal Server Error|Bad Gateway|Service Unavailable|Gateway Timeout|Not Found|Bad Request|Conflict)\\b',
        'toBeOK',
      ],
    },
    severity: 'high',
    fixHint:
      'Check the backend / API response for this endpoint; if the contract changed, update mocks and expectations.',
  },
  {
    id: 'test-code-error',
    reason: 'Test code bug',
    category: 'failure',
    name: 'Test code error (TypeError / ReferenceError / import)',
    description:
      'A bug in test or page-object code rather than the application: undefined values, bad imports, syntax errors.',
    match: {
      messageRegex: [
        '^\\s*(Error: )?(TypeError|ReferenceError|SyntaxError|RangeError)\\b',
        'Cannot find (module|package)',
        '\\bis not a function\\b',
        '\\bis not defined\\b',
        'Cannot read propert(y|ies) of (undefined|null)',
        'Transform failed|Unexpected token',
      ],
    },
    severity: 'high',
    fixHint:
      'Fix the test / helper code at the stack location; this is not an application problem.',
  },
  {
    id: 'timeout-action',
    reason: 'Timing / performance',
    category: 'failure',
    name: 'Timeout: test or action timeout',
    description:
      'The test or an action exceeded its timeout without a more specific cause: slow application or a missing wait.',
    match: {
      messageRegex: [
        'Test timeout of \\d+ms exceeded',
        '\\bTimeout \\d+ms exceeded',
        'Exceeded timeout of \\d+ ?ms',
      ],
    },
    severity: 'medium',
    fixHint:
      'Add an explicit wait for the expected state, or investigate why the app is slow; avoid blindly raising timeouts.',
  },
  {
    id: 'assertion-mismatch',
    reason: 'Value mismatch',
    category: 'failure',
    name: 'Assertion mismatch (text / value / count)',
    description:
      'The page or value was reachable but did not match the expectation: changed copy, value, count or state.',
    match: {
      messageRegex: ['\\bexpect\\([^)]*\\)\\.(not\\.)?to[A-Z]\\w*', '^\\s*(Error: )?expect\\.\\w+'],
    },
    reasons: [
      {
        label: 'Text change',
        messageRegex: [
          '\\bexpect\\([^)]*\\)\\.(?:not\\.)?(?:toHaveText|toContainText|toHaveTitle|toHaveAccessibleName|toHaveAccessibleDescription|toMatchAriaSnapshot)\\b',
        ],
      },
      { label: 'Count change', messageRegex: ['\\bexpect\\([^)]*\\)\\.(?:not\\.)?toHaveCount\\b'] },
      {
        label: 'Attribute / value change',
        messageRegex: [
          '\\bexpect\\([^)]*\\)\\.(?:not\\.)?(?:toHaveValues?|toHaveAttribute|toHaveClass|toHaveCSS|toHaveId|toHaveJSProperty)\\b',
        ],
      },
      {
        label: 'Element state change',
        messageRegex: [
          '\\bexpect\\([^)]*\\)\\.(?:not\\.)?(?:toBeVisible|toBeHidden|toBeEnabled|toBeDisabled|toBeChecked|toBeEditable|toBeFocused|toBeAttached|toBeEmpty|toBeInViewport)\\b',
        ],
      },
      { label: 'URL change', messageRegex: ['\\bexpect\\(page\\)\\.(?:not\\.)?toHaveURL\\b'] },
    ],
    severity: 'medium',
    fixHint:
      'Compare expected vs received. If the product behaviour changed intentionally, update the expectation.',
  },

  // ---- Catch-all ---------------------------------------------------------------------
  {
    id: 'uncategorized',
    reason: 'Uncategorized',
    category: 'failure',
    name: 'Uncategorized',
    description:
      'No rule matched. Grouped by a normalized error fingerprint so identical errors stay together.',
    match: { outcome: ['unexpected', 'skipped'] },
    severity: 'medium',
    fixHint: 'Inspect the error manually; consider adding a custom rule in rca.config.ts.',
    confidence: 'low',
  },
];
