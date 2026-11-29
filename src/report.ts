import { summarizeGroups, type GroupSummary } from './grouping.js';
import type { GroupTrend, TrendSummary } from './history.js';
import type { Group, RunData } from './types.js';

/** A group as stored in JSON: tests are referenced by id. */
export type ReportGroup = Omit<Group, 'tests'> & {
  testIds: string[];
  /** Markdown "AI Fix Context" pack (added in M4). */
  aiContext?: string;
  /** Ticket ids (e.g. JIRA-123) found in skip reasons. */
  tickets?: string[];
  /** Affected tests weighted by criticality tags (@critical = 3, @smoke = 2, other = 1). */
  impact: number;
  trend?: GroupTrend;
};

/** The complete, serializable report (`rca-report.json`). */
export interface RcaReport extends RunData {
  title: string;
  summary: GroupSummary;
  groups: ReportGroup[];
  trend?: TrendSummary;
}

const TICKET = /\b[A-Z][A-Z0-9]{1,9}-\d{1,6}\b/g;
const TAG_WEIGHT: Record<string, number> = { '@critical': 3, '@smoke': 2 };

function ticketsOf(g: Group): string[] {
  const found = new Set<string>();
  for (const t of g.tests) {
    for (const a of t.annotations) {
      for (const m of a.description?.matchAll(TICKET) ?? []) found.add(m[0]);
    }
  }
  return [...found].sort();
}

function impactOf(g: Group): number {
  return g.tests.reduce(
    (sum, t) => sum + Math.max(1, ...t.tags.map((tag) => TAG_WEIGHT[tag.toLowerCase()] ?? 1)),
    0,
  );
}

export interface BuildReportExtras {
  aiContexts?: Map<string, string>;
  trend?: { byKey: Map<string, GroupTrend>; summary: TrendSummary };
}

/** Assembles the serializable report from run data and groups. */
export function buildReport(
  run: RunData,
  groups: Group[],
  title: string,
  extras: BuildReportExtras = {},
): RcaReport {
  const report: RcaReport = {
    ...run,
    title,
    summary: summarizeGroups(groups),
    groups: groups.map(({ tests, ...rest }) => {
      const g: ReportGroup = {
        ...rest,
        testIds: tests.map((t) => t.id),
        impact: impactOf({ ...rest, tests }),
      };
      const ctx = extras.aiContexts?.get(rest.id);
      if (ctx) g.aiContext = ctx;
      const tickets = ticketsOf({ ...rest, tests });
      if (tickets.length) g.tickets = tickets;
      const trend = extras.trend?.byKey.get(rest.id);
      if (trend) g.trend = trend;
      return g;
    }),
  };
  if (extras.trend) report.trend = extras.trend.summary;
  return report;
}
