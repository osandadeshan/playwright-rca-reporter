import os from 'node:os';
import path from 'node:path';
import type { FullConfig, FullResult, Reporter, Suite, TestError } from '@playwright/test/reporter';
import { collectTests, computeTotals, normalizeError } from './collector.js';
import { loadConfigFile } from './config-loader.js';
import { resolveConfig, type RcaConfig } from './config.js';
import { gitInfoFromEnv } from './git.js';
import { generateOutputs } from './pipeline.js';
import { SCHEMA_VERSION, type NormalizedError, type RunData } from './types.js';

export { defineConfig, DEFAULT_CONFIG, resolveConfig } from './config.js';
export type { RcaConfig } from './config.js';
export { loadConfigFile } from './config-loader.js';
export { defaultRules } from './rules/default-rules.js';
export { Classifier, classifyTest, mergeRules } from './classifier.js';
export { groupTests, summarizeGroups } from './grouping.js';
export { buildReport } from './report.js';
export type { RcaReport, ReportGroup } from './report.js';
export { renderHtml } from './html-renderer.js';
export { buildAiContext, buildAllAiContexts, writeAiContextFiles } from './ai-context.js';
export { createRedactor } from './redact.js';
export { generateOutputs } from './pipeline.js';
export { mergeRunData, readRunDataFile } from './merge.js';
export type * from './types.js';

/** Reporter options: any config key, plus the path of a config file to load. */
export interface RcaReporterOptions extends Partial<RcaConfig> {
  /** Config file to load (default: `rca.config.(ts|mjs|js|cjs|json)` next to the Playwright config). */
  configFile?: string;
}

function baseUrlOf(config: FullConfig): { baseURL?: string } {
  const url = config.projects
    .map((p) => p.use.baseURL)
    .find((u): u is string => typeof u === 'string');
  return url ? { baseURL: url } : {};
}

/**
 * Directory that relative paths resolve against: the folder of the Playwright config file
 * (like the built-in HTML reporter). `config.rootDir` is the *test* directory, which is not
 * what users expect for `outputDir` or for project-relative spec paths.
 */
export function resolveBaseDir(config: FullConfig): string {
  return typeof config.configFile === 'string' && config.configFile !== ''
    ? path.dirname(config.configFile)
    : process.cwd();
}

function log(message: string): void {
  process.stderr.write(`[rca] ${message}\n`);
}

/**
 * Playwright reporter that groups failed and skipped tests by root cause.
 *
 * All processing happens in `onEnd`; `onTestEnd` is intentionally empty because it fires once
 * per retry attempt. The reporter never throws and leaves the exit code alone unless you opt in
 * to `thresholds`.
 *
 * @example
 * reporter: [['html'], ['@maxsoftlk/playwright-rca-reporter', { outputDir: 'rca-report' }]]
 */
export default class RcaReporter implements Reporter {
  private pwConfig?: FullConfig;
  private suite?: Suite;
  private startedAt = new Date();
  private globalErrors: NormalizedError[] = [];

  constructor(private readonly options: RcaReporterOptions = {}) {}

  printsToStdio(): boolean {
    return false;
  }

  onBegin(config: FullConfig, suite: Suite): void {
    this.pwConfig = config;
    this.suite = suite;
    this.startedAt = new Date();
  }

  onTestEnd(): void {
    // Intentionally empty: fires once per attempt, so it must not be used for counting.
    // Final outcomes are read from `suite.allTests()` in `onEnd`.
  }

  onError(error: TestError): void {
    try {
      this.globalErrors.push(
        normalizeError(error, this.pwConfig ? resolveBaseDir(this.pwConfig) : process.cwd()),
      );
    } catch {
      /* never throw from a reporter */
    }
  }

  async onEnd(result: FullResult): Promise<{ status?: FullResult['status'] } | undefined> {
    try {
      if (!this.suite || !this.pwConfig) return undefined;
      const rootDir = resolveBaseDir(this.pwConfig);
      const { configFile, ...inline } = this.options;
      const loaded = await loadConfigFile(rootDir, configFile);
      for (const w of loaded.warnings) log(w);
      const config = resolveConfig(loaded.config, inline);

      const tests = collectTests(this.suite, rootDir);
      const run: RunData = {
        schemaVersion: SCHEMA_VERSION,
        startedAt: this.startedAt.toISOString(),
        durationMs: result.duration,
        status: result.status,
        environment: {
          playwrightVersion: this.pwConfig.version,
          node: process.version,
          os: `${os.platform()} ${os.release()}`,
          projects: this.pwConfig.projects.map((p) => p.name),
          ...baseUrlOf(this.pwConfig),
          workers: this.pwConfig.workers,
          ci: Boolean(process.env.CI),
          ...gitInfoFromEnv(),
        },
        totals: computeTotals(tests),
        tests,
        globalErrors: this.globalErrors,
      };
      const { breaches, warnings } = await generateOutputs(run, config, rootDir);
      for (const w of warnings) log(w);
      if (breaches.length > 0) {
        log(`thresholds exceeded:\n  - ${breaches.join('\n  - ')}`);
        // Escalate only: never turn a failing run into a passing one.
        if (result.status === 'passed') return { status: 'failed' };
      }
    } catch (err) {
      log(`reporter failed: ${err instanceof Error ? err.message : String(err)}`);
    }
    return undefined;
  }
}
