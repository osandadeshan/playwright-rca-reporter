const { defineConfig, devices } = require('@playwright/test');

module.exports = defineConfig({
  testDir: './tests',
  retries: 1,
  workers: 2,
  timeout: 8000,
  expect: { timeout: 1000 },
  use: {
    baseURL: 'https://app.test',
    actionTimeout: 1500,
    navigationTimeout: 3000,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  // Platform-independent snapshot location so baselines can be committed.
  snapshotPathTemplate: '{testDir}/__snapshots__/{testFilePath}/{arg}{ext}',
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  reporter: [
    ['html', { open: 'never', outputFolder: 'playwright-report' }],
    // Loaded by path while developing; the integration test loads it by package name.
    [
      process.env.RCA_REPORTER ?? '../../dist/index.cjs',
      { outputDir: 'rca-report', git: { enabled: false } },
    ],
  ],
});
