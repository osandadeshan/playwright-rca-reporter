import { readFileSync } from 'node:fs';
import { computeTotals } from './collector.js';
import { SCHEMA_VERSION, type NormalizedTest, type RunData } from './types.js';

const OUTCOME_RANK: Record<NormalizedTest['outcome'], number> = {
  unexpected: 3,
  flaky: 2,
  skipped: 1,
  expected: 0,
};
const STATUS_RANK = ['passed', 'skipped', 'interrupted', 'timedout', 'failed'];

/** Validates that parsed JSON looks like a report written by this package. */
export function parseRunData(raw: unknown, source = 'input'): RunData {
  const r = raw as Partial<RunData> | null;
  if (
    !r ||
    typeof r !== 'object' ||
    !Array.isArray(r.tests) ||
    typeof r.schemaVersion !== 'number'
  ) {
    throw new Error(`${source}: not an rca-report.json (missing "schemaVersion" / "tests")`);
  }
  if (r.schemaVersion > SCHEMA_VERSION) {
    throw new Error(
      `${source}: schemaVersion ${r.schemaVersion} is newer than supported (${SCHEMA_VERSION}); upgrade the package`,
    );
  }
  return r as RunData;
}

/** Reads and validates one `rca-report.json`. */
export function readRunDataFile(file: string): RunData {
  return parseRunData(JSON.parse(readFileSync(file, 'utf8')), file);
}

/**
 * Merges shard reports into one run. Shards are disjoint in normal use; if a test id appears
 * twice, the worse outcome wins. Totals are recomputed from the merged tests.
 */
export function mergeRunData(runs: RunData[]): RunData {
  if (runs.length === 0) throw new Error('nothing to merge');
  const byId = new Map<string, NormalizedTest>();
  for (const run of runs) {
    for (const t of run.tests) {
      const existing = byId.get(t.id);
      if (!existing || OUTCOME_RANK[t.outcome] > OUTCOME_RANK[existing.outcome]) byId.set(t.id, t);
    }
  }
  const tests = [...byId.values()].sort(
    (a, b) => a.file.localeCompare(b.file) || a.line - b.line || a.project.localeCompare(b.project),
  );
  const first = runs[0] as RunData;
  const status = runs
    .map((r) => r.status)
    .reduce(
      (worst, s) =>
        STATUS_RANK.indexOf(s.toLowerCase()) > STATUS_RANK.indexOf(worst.toLowerCase()) ? s : worst,
      first.status,
    );
  const projects = [...new Set(runs.flatMap((r) => r.environment.projects))];
  return {
    ...first,
    schemaVersion: SCHEMA_VERSION,
    startedAt: runs.map((r) => r.startedAt).sort()[0] ?? first.startedAt,
    durationMs: Math.max(...runs.map((r) => r.durationMs)),
    status,
    environment: {
      ...first.environment,
      projects,
      workers: runs.reduce((n, r) => n + (r.environment.workers || 0), 0),
    },
    totals: computeTotals(tests),
    tests,
    globalErrors: runs.flatMap((r) => r.globalErrors ?? []),
  };
}
