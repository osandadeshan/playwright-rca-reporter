import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import type { Category, Group } from './types.js';

export const HISTORY_SCHEMA_VERSION = 1;
const MAX_FIRST_SEEN = 5000;

export interface HistoryGroup {
  key: string;
  ruleId: string;
  name: string;
  category: Category;
  count: number;
}

export interface HistoryRun {
  id: string;
  startedAt: string;
  branch?: string;
  commit?: string;
  totalTests: number;
  groups: HistoryGroup[];
}

export interface HistoryFile {
  schemaVersion: number;
  runs: HistoryRun[];
  /** Fingerprint -> ISO date it was first seen (survives `keepRuns` pruning). */
  firstSeen: Record<string, string>;
}

/** Per-group trend relative to the previous recorded run. */
export interface GroupTrend {
  status: 'new' | 'recurring';
  firstSeen: string;
  runsSeen: number;
  previousCount?: number;
}

export interface TrendSummary {
  /** Absent when there is no earlier run to compare with. */
  previousRunAt?: string;
  newCauses: number;
  recurringCauses: number;
  /** Causes present in the previous run but gone now. */
  fixed: HistoryGroup[];
}

export function emptyHistory(): HistoryFile {
  return { schemaVersion: HISTORY_SCHEMA_VERSION, runs: [], firstSeen: {} };
}

/** Reads the history file; a missing, corrupt or newer-schema file yields an empty history. */
export function loadHistory(file: string): HistoryFile {
  try {
    if (!existsSync(file)) return emptyHistory();
    const raw: unknown = JSON.parse(readFileSync(file, 'utf8'));
    const h = raw as Partial<HistoryFile>;
    if (!h || !Array.isArray(h.runs) || typeof h.firstSeen !== 'object' || h.firstSeen === null)
      return emptyHistory();
    if (typeof h.schemaVersion === 'number' && h.schemaVersion > HISTORY_SCHEMA_VERSION)
      return emptyHistory();
    return { schemaVersion: HISTORY_SCHEMA_VERSION, runs: h.runs, firstSeen: h.firstSeen };
  } catch {
    return emptyHistory();
  }
}

/** Writes atomically (temp file + rename) so a crash can't leave a corrupt history. */
export function saveHistory(file: string, history: HistoryFile): void {
  mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  writeFileSync(tmp, `${JSON.stringify(history, null, 2)}\n`);
  renameSync(tmp, file);
}

function toHistoryGroups(groups: Group[]): HistoryGroup[] {
  return groups.map((g) => ({
    key: g.fingerprint,
    ruleId: g.ruleId,
    name: g.name,
    category: g.category,
    count: g.tests.length,
  }));
}

/**
 * Compares the current groups with the previous run. Pure: does not modify `history`.
 * Re-running with the same `runId` (e.g. an offline rebuild) compares with the run before it.
 */
export function computeTrend(
  groups: Group[],
  history: HistoryFile,
  runId: string,
): { byKey: Map<string, GroupTrend>; summary: TrendSummary } {
  const previous = [...history.runs].reverse().find((r) => r.id !== runId);
  const prevByKey = new Map((previous?.groups ?? []).map((g) => [g.key, g]));
  const byKey = new Map<string, GroupTrend>();
  let newCauses = 0;
  let recurringCauses = 0;
  for (const g of groups) {
    const key = g.fingerprint;
    const priorRuns = history.runs.filter(
      (r) => r.id !== runId && r.groups.some((x) => x.key === key),
    ).length;
    const firstSeen = history.firstSeen[key] ?? runId;
    const isRecurring =
      priorRuns > 0 || (history.firstSeen[key] !== undefined && history.firstSeen[key] !== runId);
    const trend: GroupTrend = {
      status: isRecurring ? 'recurring' : 'new',
      firstSeen,
      runsSeen: priorRuns + 1,
    };
    const prev = prevByKey.get(key);
    if (prev) trend.previousCount = prev.count;
    byKey.set(g.id, trend);
    if (isRecurring) recurringCauses++;
    else newCauses++;
  }
  const currentKeys = new Set(groups.map((g) => g.fingerprint));
  const fixed = (previous?.groups ?? []).filter((g) => !currentKeys.has(g.key));
  const summary: TrendSummary = { newCauses, recurringCauses, fixed };
  if (previous) summary.previousRunAt = previous.startedAt;
  return { byKey, summary };
}

/** Returns a new history with this run recorded (idempotent per `run.id`) and old runs pruned. */
export function recordRun(
  history: HistoryFile,
  run: { id: string; startedAt: string; branch?: string; commit?: string; totalTests: number },
  groups: Group[],
  keepRuns: number,
): HistoryFile {
  const entry: HistoryRun = { ...run, groups: toHistoryGroups(groups) };
  const runs = [...history.runs.filter((r) => r.id !== run.id), entry].slice(
    -Math.max(1, keepRuns),
  );
  let firstSeen: Record<string, string> = { ...history.firstSeen };
  for (const g of groups)
    if (!(g.fingerprint in firstSeen)) firstSeen[g.fingerprint] = run.startedAt;
  const entries = Object.entries(firstSeen);
  if (entries.length > MAX_FIRST_SEEN) {
    // Keep the most recently first-seen keys.
    entries.sort((a, b) => b[1].localeCompare(a[1]));
    firstSeen = Object.fromEntries(entries.slice(0, MAX_FIRST_SEEN));
  }
  return { schemaVersion: HISTORY_SCHEMA_VERSION, runs, firstSeen };
}
