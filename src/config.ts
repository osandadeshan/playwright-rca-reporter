import type { Pattern, Rule } from './types.js';

/**
 * User-facing configuration. Extended in later milestones (rules, redaction, history, ...).
 */
export interface RcaConfig {
  /** Output directory, relative to the Playwright `rootDir`. @default "rca-report" */
  outputDir: string;
  /** Title shown in the HTML report. @default "Test Failure & Skip Root-Cause Analysis" */
  reportTitle: string;
  /** Include flaky (passed-on-retry) tests as an informational group. @default true */
  includeFlaky: boolean;
  /** Include skipped tests. @default true */
  includeSkipped: boolean;
  /** Custom rules. By default they are merged with the built-in rules (see `rulesMode`). */
  rules: Rule[];
  /**
   * `merge`: custom rules take priority and a rule with a default's `id` replaces it.
   * `override`: only the custom rules are used.
   * @default "merge"
   */
  rulesMode: 'merge' | 'override';
  /** Write `ai-context/*.md` and embed the packs in the report. @default true */
  aiContext: boolean;
  /** Representative tests described in detail per group. @default 3 */
  maxRepresentativeTests: number;
  /** Max characters per AI context pack (~4 chars per token; 24000 ≈ 6k tokens). @default 24000 */
  maxContextChars: number;
  /** Extra redaction patterns, added to the built-in secret patterns. */
  redactPatterns: Pattern[];
  /** Project conventions included in every AI context (one bullet each). */
  aiGuidelines: string | string[];
  /** Git integration (last change per spec file in AI contexts). */
  git: { enabled: boolean };
  /** Run-over-run trend tracking. The file must be persisted between CI runs (cache / artifact). */
  history: {
    enabled: boolean;
    /** Relative to `outputDir` unless absolute. @default "history.json" */
    file: string;
    /** Runs kept in the file. @default 30 */
    keepRuns: number;
  };
  ci: {
    /** Append a Markdown summary to `$GITHUB_STEP_SUMMARY`. `auto` = only when that variable is set. @default "auto" */
    summary: boolean | 'auto';
    /**
     * Slack / Teams-compatible incoming webhook (receives counts and root-cause names only,
     * never error text). Also read from the `RCA_WEBHOOK_URL` environment variable.
     */
    webhookUrl?: string;
    /** @default "failure" */
    webhookOn: 'failure' | 'always';
  };
  /**
   * Opt-in quality gates. When a limit is exceeded the run is marked failed (the reporter can
   * only escalate, never hide a failure). Unset limits are not checked.
   */
  thresholds: {
    maxFailed?: number;
    maxUncategorized?: number;
    maxNewRootCauses?: number;
    maxSkippedWithoutReason?: number;
    minExplainedPercent?: number;
  };
}

export const DEFAULT_CONFIG: RcaConfig = {
  outputDir: 'rca-report',
  reportTitle: 'Test Failure & Skip Root-Cause Analysis',
  includeFlaky: true,
  includeSkipped: true,
  rules: [],
  rulesMode: 'merge',
  aiContext: true,
  maxRepresentativeTests: 3,
  maxContextChars: 24000,
  redactPatterns: [],
  aiGuidelines: [],
  git: { enabled: true },
  history: { enabled: true, file: 'history.json', keepRuns: 30 },
  ci: { summary: 'auto', webhookOn: 'failure' },
  thresholds: {},
};

/** Type helper for `rca.config.ts`. */
export function defineConfig(config: Partial<RcaConfig>): Partial<RcaConfig> {
  return config;
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v) && !(v instanceof RegExp);
}

function mergeInto(target: Record<string, unknown>, source: Record<string, unknown>): void {
  for (const [key, value] of Object.entries(source)) {
    if (value === undefined) continue;
    const current = target[key];
    if (isPlainObject(value) && isPlainObject(current)) {
      const copy = { ...current };
      mergeInto(copy, value);
      target[key] = copy;
    } else {
      target[key] = value;
    }
  }
}

/**
 * Merges config layers over the defaults; later layers win. Nested objects (`git`, `history`,
 * `ci`, `thresholds`) merge per key; arrays and primitives replace. `undefined` is ignored.
 */
export function resolveConfig(...layers: Array<Partial<RcaConfig> | undefined>): RcaConfig {
  const out = structuredClone({ ...DEFAULT_CONFIG, rules: [] as Rule[] }) as unknown as Record<
    string,
    unknown
  >;
  for (const layer of layers) if (layer) mergeInto(out, layer as Record<string, unknown>);
  return out as unknown as RcaConfig;
}
