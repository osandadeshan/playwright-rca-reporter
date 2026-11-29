import { test } from '@playwright/test';

test.skip('legacy export works', async () => {});
test.skip('legacy import works', async () => {});

test('blocked by a ticket', async () => {
  test.skip(true, 'Blocked by JIRA-4521: backend not ready');
});

test('invoice rounding', async () => {
  test.fixme(true, 'JIRA-77 invoice rounding rewrite');
});

test('windows-only printer dialog', async () => {
  test.skip(process.platform !== 'win32', 'Only runs on Windows');
});

test('new checkout behind a flag', async () => {
  test.skip(true, 'Feature flag NEW_CHECKOUT is disabled in staging');
});

test.describe.skip('retired reports', () => {
  test('monthly report', async () => {});
  test('yearly report', async () => {});
});
