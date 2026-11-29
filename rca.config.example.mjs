// Copy to rca.config.mjs (or run `npx playwright-rca init`).
export default {
  outputDir: 'rca-report',
  reportTitle: 'Nightly regression – root causes',
  includeFlaky: true,
  includeSkipped: true,
  aiGuidelines: ['Prefer getByRole / getByTestId locators.', 'Never add fixed sleeps.'],
  redactPatterns: [/internal-token-[a-z0-9]+/gi],
  history: { enabled: true, file: 'history.json', keepRuns: 30 },
  ci: { summary: 'auto', webhookOn: 'failure' },
  thresholds: { maxUncategorized: 0, minExplainedPercent: 80 },
  rules: [
    {
      id: 'payments-sandbox-down',
      category: 'failure',
      name: 'Payments sandbox unavailable',
      description: 'The payment provider sandbox rejected or dropped the request.',
      match: { messageRegex: ['sandbox\\.payments\\.example'], urlPattern: 'payments' },
      severity: 'high',
      fixHint: 'Check the provider status page; this is not a test bug.',
      owner: '@payments-team',
    },
  ],
};
