import { appendFileSync } from 'node:fs';
import type { RcaConfig } from './config.js';
import type { RcaReport } from './report.js';
import { truncate } from './text.js';

const cell = (s: string): string => s.replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');

/** Markdown summary for CI job pages (GitHub step summary) and `summary.md`. */
export function buildSummaryMarkdown(report: RcaReport, top = 10): string {
  const t = report.totals;
  const lines: string[] = [
    `## ${report.title}`,
    '',
    `**${t.passed} passed · ${t.failed} failed · ${t.skipped} skipped · ${t.flaky} flaky** — ${report.summary.rootCauses} root cause${report.summary.rootCauses === 1 ? '' : 's'}, ${report.summary.explainedPercent}% of failures explained`,
    '',
  ];
  if (report.groups.length === 0) {
    lines.push('No failed, skipped or flaky tests.');
    return `${lines.join('\n')}\n`;
  }
  lines.push(
    '| # | Execution status | Category | Root cause | Tests | Severity | Trend |',
    '|---|---|---|---|---|---|---|',
  );
  for (const g of report.groups.slice(0, top)) {
    const name = g.detail ? `${g.name} — ${truncate(g.detail, 80)}` : g.name;
    lines.push(
      `| ${g.number} | ${g.category} | ${cell(g.reason)} | ${cell(name)} | ${g.testIds.length} | ${g.severity} | ${g.trend?.status ?? '–'} |`,
    );
  }
  if (report.groups.length > top)
    lines.push('', `…and ${report.groups.length - top} more root causes (see the full report).`);
  if (report.trend?.previousRunAt) {
    const fixed = report.trend.fixed.length;
    lines.push(
      '',
      `**Trend vs ${report.trend.previousRunAt.slice(0, 10)}:** ${report.trend.newCauses} new · ${report.trend.recurringCauses} recurring · ${fixed} fixed`,
    );
    for (const f of report.trend.fixed.slice(0, 5))
      lines.push(`- ✅ fixed: ${cell(f.name)} (${f.count} test${f.count === 1 ? '' : 's'})`);
  }
  return `${lines.join('\n')}\n`;
}

/** Appends the summary to `$GITHUB_STEP_SUMMARY` when enabled. Returns whether it wrote. */
export function writeGithubSummary(
  report: RcaReport,
  setting: RcaConfig['ci']['summary'],
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  const file = env.GITHUB_STEP_SUMMARY;
  if (setting === false || !file) return false;
  appendFileSync(file, `${buildSummaryMarkdown(report)}\n`);
  return true;
}

/** Short plain-text message for chat webhooks. Contains counts and cause names, never errors. */
export function buildWebhookText(report: RcaReport): string {
  const t = report.totals;
  const head = `${report.title}: ${t.failed} failed, ${t.skipped} skipped, ${t.flaky} flaky of ${t.total} — ${report.summary.rootCauses} root causes`;
  const top = report.groups
    .slice(0, 5)
    .map((g) => `• ${g.name} (${g.testIds.length})`)
    .join('\n');
  const branch = report.environment.branch ? `\nbranch: ${report.environment.branch}` : '';
  return `${head}${branch}${top ? `\n${top}` : ''}`;
}

export type FetchLike = (
  url: string,
  init: { method: string; headers: Record<string, string>; body: string; signal: AbortSignal },
) => Promise<{ ok: boolean; status: number }>;

/**
 * POSTs the summary to a webhook (opt-in). Never throws; returns a status message for logging,
 * or undefined when nothing was sent.
 */
export async function postWebhook(
  report: RcaReport,
  ci: RcaConfig['ci'],
  env: NodeJS.ProcessEnv = process.env,
  fetchImpl: FetchLike | undefined = globalThis.fetch as unknown as FetchLike | undefined,
): Promise<string | undefined> {
  const url = ci.webhookUrl ?? env.RCA_WEBHOOK_URL;
  if (!url) return undefined;
  if (
    ci.webhookOn === 'failure' &&
    report.totals.failed === 0 &&
    !report.groups.some((g) => g.category === 'failure')
  )
    return undefined;
  if (!fetchImpl) return 'webhook skipped: fetch is not available (Node >= 18 required)';
  if (!/^https?:\/\//i.test(url)) return 'webhook skipped: URL must start with http(s)://';
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetchImpl(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ text: buildWebhookText(report) }),
      signal: controller.signal,
    });
    return res.ok ? undefined : `webhook responded with HTTP ${res.status}`;
  } catch (err) {
    return `webhook failed: ${err instanceof Error ? err.message : String(err)}`;
  } finally {
    clearTimeout(timer);
  }
}

/** Evaluates opt-in thresholds; returns one message per breached limit. */
export function evaluateThresholds(report: RcaReport, limits: RcaConfig['thresholds']): string[] {
  const out: string[] = [];
  const over = (value: number, max: number | undefined, label: string): void => {
    if (max !== undefined && value > max) out.push(`${label}: ${value} > allowed ${max}`);
  };
  over(report.totals.failed, limits.maxFailed, 'failed tests');
  over(
    report.groups
      .filter((g) => g.ruleId === 'uncategorized')
      .reduce((n, g) => n + g.testIds.length, 0),
    limits.maxUncategorized,
    'uncategorized failures',
  );
  over(report.trend?.newCauses ?? 0, limits.maxNewRootCauses, 'new root causes');
  over(
    report.groups
      .filter((g) => g.ruleId === 'skip-no-reason')
      .reduce((n, g) => n + g.testIds.length, 0),
    limits.maxSkippedWithoutReason,
    'tests skipped without a reason',
  );
  if (
    limits.minExplainedPercent !== undefined &&
    report.summary.explainedPercent < limits.minExplainedPercent
  ) {
    out.push(
      `failures explained: ${report.summary.explainedPercent}% < required ${limits.minExplainedPercent}%`,
    );
  }
  return out;
}
