import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { groupTests } from '../../src/grouping.js';
import {
  computeTrend,
  emptyHistory,
  loadHistory,
  recordRun,
  saveHistory,
} from '../../src/history.js';
import { sample } from '../helpers/builders.js';

const loc = (l: string): string =>
  `Error: expect(locator).toBeVisible() failed\n\nLocator: ${l}\nReceived: <element(s) not found>`;
const run = (id: string) => ({ id, startedAt: id, totalTests: 10 });

describe('history & trend', () => {
  it('first run: everything is new, nothing fixed, no previous date', () => {
    const groups = groupTests([sample({ message: loc('a') })]);
    const { byKey, summary } = computeTrend(groups, emptyHistory(), '2025-01-01T00:00:00Z');
    expect(byKey.get(groups[0]!.id)?.status).toBe('new');
    expect(summary).toEqual({ newCauses: 1, recurringCauses: 0, fixed: [] });
  });

  it('classifies new / recurring / fixed against the previous run', () => {
    const run1 = groupTests([
      sample({ id: '1', message: loc('a') }),
      sample({ id: '2', message: loc('b') }),
    ]);
    const h1 = recordRun(emptyHistory(), run(' 2025-01-01T00:00:00Z'.trim()), run1, 30);
    const run2 = groupTests([
      sample({ id: '1', message: loc('a') }),
      sample({ id: '3', message: 'Error: page.goto: net::ERR_NAME_NOT_RESOLVED at https://x.io/' }),
    ]);
    const { byKey, summary } = computeTrend(run2, h1, '2025-01-02T00:00:00Z');
    const statuses = Object.fromEntries(run2.map((g) => [g.ruleId, byKey.get(g.id)]));
    expect(statuses['locator-not-found']).toMatchObject({
      status: 'recurring',
      runsSeen: 2,
      previousCount: 1,
      firstSeen: '2025-01-01T00:00:00Z',
    });
    expect(statuses.environment?.status).toBe('new');
    expect(summary.previousRunAt).toBe('2025-01-01T00:00:00Z');
    expect(summary.fixed.map((f) => f.ruleId)).toEqual(['locator-not-found']); // locator "b" is gone
    expect(summary.newCauses).toBe(1);
    expect(summary.recurringCauses).toBe(1);
  });

  it('is idempotent: rebuilding the same run id does not mark causes as recurring or duplicate runs', () => {
    const groups = groupTests([sample({ message: loc('a') })]);
    const h = recordRun(emptyHistory(), run('2025-01-01T00:00:00Z'), groups, 30);
    const again = recordRun(h, run('2025-01-01T00:00:00Z'), groups, 30);
    expect(again.runs).toHaveLength(1);
    expect(
      computeTrend(groups, again, '2025-01-01T00:00:00Z').byKey.get(groups[0]!.id)?.status,
    ).toBe('new');
  });

  it('keeps only keepRuns runs but remembers firstSeen', () => {
    let h = emptyHistory();
    const groups = groupTests([sample({ message: loc('a') })]);
    for (let d = 1; d <= 5; d++) h = recordRun(h, run(`2025-01-0${d}T00:00:00Z`), groups, 3);
    expect(h.runs.map((r) => r.id)).toEqual([
      '2025-01-03T00:00:00Z',
      '2025-01-04T00:00:00Z',
      '2025-01-05T00:00:00Z',
    ]);
    expect(Object.values(h.firstSeen)).toEqual(['2025-01-01T00:00:00Z']);
  });

  it('saves atomically and survives missing / corrupt / newer-schema files', () => {
    const dir = mkdtempSync(path.join(os.tmpdir(), 'rca-h-'));
    const file = path.join(dir, 'sub', 'history.json');
    expect(loadHistory(file)).toEqual(emptyHistory());
    const h = recordRun(
      emptyHistory(),
      run('2025-01-01T00:00:00Z'),
      groupTests([sample({ message: loc('a') })]),
      30,
    );
    saveHistory(file, h);
    expect(loadHistory(file)).toEqual(h);
    writeFileSync(file, '{ not json');
    expect(loadHistory(file)).toEqual(emptyHistory());
    writeFileSync(file, JSON.stringify({ schemaVersion: 99, runs: [], firstSeen: {} }));
    expect(loadHistory(file)).toEqual(emptyHistory());
    writeFileSync(file, JSON.stringify([1, 2]));
    expect(loadHistory(file)).toEqual(emptyHistory());
    expect(readFileSync(file, 'utf8')).toBeTruthy();
  });
});
