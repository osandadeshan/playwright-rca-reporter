import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { buildAllAiContexts, writeAiContextFiles, type AiContextDeps } from './ai-context.js';
import {
  buildSummaryMarkdown,
  evaluateThresholds,
  postWebhook,
  writeGithubSummary,
  type FetchLike,
} from './ci.js';
import { mergeRules } from './classifier.js';
import type { RcaConfig } from './config.js';
import { groupTests } from './grouping.js';
import { computeTrend, loadHistory, recordRun, saveHistory } from './history.js';
import { renderHtml } from './html-renderer.js';
import { buildReport, type RcaReport } from './report.js';
import type { RunData } from './types.js';

export interface PipelineDeps {
  env?: NodeJS.ProcessEnv;
  fetch?: FetchLike;
  ai?: AiContextDeps;
}

export interface PipelineResult {
  report: RcaReport;
  /** Threshold breaches (empty unless thresholds are configured and exceeded). */
  breaches: string[];
  /** Non-fatal problems (history, webhook, ...). Logged by the caller. */
  warnings: string[];
  outDir: string;
}

/**
 * Turns run data into every output: classification, grouping, trend, AI contexts, HTML, JSON,
 * summary, CI integrations. Shared by the reporter, `build` and `merge`. Each side effect is
 * isolated, so a failing webhook or history file never loses the report.
 */
export async function generateOutputs(
  run: RunData,
  config: RcaConfig,
  rootDir: string,
  deps: PipelineDeps = {},
): Promise<PipelineResult> {
  const warnings: string[] = [];
  const outDir = path.resolve(rootDir, config.outputDir);
  const env = deps.env ?? process.env;

  const groups = groupTests(run.tests, {
    includeFlaky: config.includeFlaky,
    includeSkipped: config.includeSkipped,
    rules: mergeRules(config.rules, config.rulesMode),
  });

  const historyFile = path.resolve(outDir, config.history.file);
  let history = config.history.enabled ? loadHistory(historyFile) : undefined;
  const trend = history ? computeTrend(groups, history, run.startedAt) : undefined;

  const aiContexts = config.aiContext
    ? buildAllAiContexts(
        groups,
        run.environment,
        rootDir,
        {
          maxRepresentativeTests: config.maxRepresentativeTests,
          maxContextChars: config.maxContextChars,
          redactPatterns: config.redactPatterns,
          aiGuidelines: config.aiGuidelines,
          gitEnabled: config.git.enabled,
        },
        deps.ai,
      )
    : undefined;

  const extras = { ...(aiContexts ? { aiContexts } : {}), ...(trend ? { trend } : {}) };
  const report = buildReport(run, groups, config.reportTitle, extras);

  mkdirSync(outDir, { recursive: true });
  const rootRelative = path.relative(outDir, rootDir).split(path.sep).join('/') || '.';
  writeFileSync(path.join(outDir, 'index.html'), renderHtml(report, { rootRelative }));
  writeFileSync(path.join(outDir, 'rca-report.json'), `${JSON.stringify(report, null, 2)}\n`);
  writeFileSync(path.join(outDir, 'summary.md'), buildSummaryMarkdown(report));
  if (aiContexts) writeAiContextFiles(outDir, groups, aiContexts);

  if (history) {
    try {
      history = recordRun(
        history,
        {
          id: run.startedAt,
          startedAt: run.startedAt,
          totalTests: run.totals.total,
          ...(run.environment.branch ? { branch: run.environment.branch } : {}),
          ...(run.environment.commit ? { commit: run.environment.commit } : {}),
        },
        groups,
        config.history.keepRuns,
      );
      saveHistory(historyFile, history);
    } catch (err) {
      warnings.push(`could not update history: ${String(err)}`);
    }
  }

  try {
    writeGithubSummary(report, config.ci.summary, env);
  } catch (err) {
    warnings.push(`could not write GitHub step summary: ${String(err)}`);
  }
  const hook = await postWebhook(
    report,
    config.ci,
    env,
    deps.fetch ?? (globalThis.fetch as unknown as FetchLike | undefined),
  );
  if (hook) warnings.push(hook);

  return { report, breaches: evaluateThresholds(report, config.thresholds), warnings, outDir };
}
