import { defaultRules } from './rules/default-rules.js';
import { truncate } from './text.js';
import type {
  Classification,
  Confidence,
  MatchContext,
  NormalizedAttempt,
  NormalizedTest,
  Pattern,
  Rule,
  Signals,
} from './types.js';

const UUID = /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi;
const ISO_TS = /\b\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?\b/g;
const QUOTED = /(["'`])(?:(?!\1)[^\\\n]|\\.){0,200}\1/g;
// Digits not glued to a preceding letter / underscore, so "1000ms" is normalized but "h1" or "sha256" are not.
const NUMBER = /(?<![A-Za-z_\d])\d+(?:\.\d+)?/g;

/** A rule with its patterns compiled once. */
interface CompiledRule {
  rule: Rule;
  message: RegExp[];
  snippet: RegExp[];
  stack: RegExp[];
  annotationDescription: RegExp[];
  reasons: Array<{ label: string; res: RegExp[] }>;
  url?: RegExp;
}

function compile(patterns: Pattern[] | undefined): RegExp[] {
  return (patterns ?? []).map((p) => (typeof p === 'string' ? new RegExp(p, 'im') : p));
}

function compileRule(rule: Rule): CompiledRule {
  const c: CompiledRule = {
    rule,
    message: compile(rule.match.messageRegex),
    snippet: compile(rule.match.snippetRegex),
    stack: compile(rule.match.stackRegex),
    annotationDescription: compile(rule.match.annotationDescriptionRegex),
    reasons: (rule.reasons ?? []).map((r) => ({ label: r.label, res: compile(r.messageRegex) })),
  };
  if (rule.match.urlPattern !== undefined) c.url = compile([rule.match.urlPattern])[0] as RegExp;
  return c;
}

const anyMatch = (res: RegExp[], text: string): boolean => res.some((re) => re.test(text));

/**
 * Merges user rules with the defaults.
 * - `merge` (default): a user rule with a default's `id` replaces it in place; new rules are
 *   placed before the defaults so they take priority.
 * - `override`: only the user rules are used.
 */
export function mergeRules(
  user: Rule[] | undefined,
  mode: 'merge' | 'override' = 'merge',
  defaults: Rule[] = defaultRules,
): Rule[] {
  if (!user || user.length === 0) return mode === 'override' ? [] : [...defaults];
  if (mode === 'override') return [...user];
  const byId = new Map(user.map((r) => [r.id, r]));
  const replaced = defaults.map((d) => byId.get(d.id) ?? d);
  const defaultIds = new Set(defaults.map((d) => d.id));
  const added = user.filter((r) => !defaultIds.has(r.id));
  return [...added, ...replaced];
}

/** Returns the attempt whose errors describe the problem (final, else last failing attempt). */
function relevantAttempt(test: NormalizedTest): NormalizedAttempt | undefined {
  if (test.final && test.final.errors.length > 0) return test.final;
  for (let i = test.history.length - 1; i >= 0; i--) {
    const a = test.history[i];
    if (a && a.errors.length > 0) return a;
  }
  return test.final;
}

/** Builds the matching context for a test. */
export function buildContext(test: NormalizedTest): MatchContext {
  const attempt = relevantAttempt(test);
  const errors = attempt?.errors ?? [];
  const message = errors.map((e) => e.message).join('\n');
  const ctx: MatchContext = {
    test,
    message,
    snippet: errors.map((e) => e.snippet ?? '').join('\n'),
    stack: errors.map((e) => e.stack ?? '').join('\n'),
  };
  if (test.final) ctx.status = test.final.status;
  const url = /https?:\/\/[^\s"'<>)]+/.exec(message);
  if (url) ctx.url = url[0];
  return ctx;
}

function defaultOutcomes(rule: Rule): string[] {
  if (rule.match.outcome) return rule.match.outcome;
  if (rule.category === 'skipped') return ['skipped'];
  if (rule.category === 'flaky') return ['flaky'];
  return ['unexpected'];
}

function matches(c: CompiledRule, ctx: MatchContext): boolean {
  const m = c.rule.match;
  const { test } = ctx;
  if (!defaultOutcomes(c.rule).includes(test.outcome)) return false;
  if (m.status && !m.status.includes(ctx.status ?? 'none')) return false;
  if (m.hook !== undefined) {
    if (m.hook === true && !test.failedHook) return false;
    if (m.hook === false && test.failedHook) return false;
    if (Array.isArray(m.hook) && !(test.failedHook && m.hook.includes(test.failedHook)))
      return false;
  }
  if (m.annotation !== undefined || m.annotationDescription || c.annotationDescription.length) {
    const ann = test.annotations.find((a) => m.annotation === undefined || a.type === m.annotation);
    if (!ann) return false;
    const desc = ann.description?.trim() ?? '';
    if (m.annotationDescription === 'present' && desc === '') return false;
    if (m.annotationDescription === 'absent' && desc !== '') return false;
    if (c.annotationDescription.length && !anyMatch(c.annotationDescription, desc)) return false;
  }
  if (c.message.length && !anyMatch(c.message, ctx.message)) return false;
  if (c.snippet.length && !anyMatch(c.snippet, ctx.snippet)) return false;
  if (c.stack.length && !anyMatch(c.stack, ctx.stack)) return false;
  if (c.url && !(ctx.url && c.url.test(ctx.url))) return false;
  if (m.custom && !m.custom(ctx)) return false;
  return true;
}

/** Normalizes volatile parts of a line so equal root causes produce equal text. */
export function normalizeLine(line: string): string {
  return line
    .replace(UUID, '<uuid>')
    .replace(ISO_TS, '<ts>')
    .replace(QUOTED, '<str>')
    .replace(NUMBER, '<n>')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 160);
}

function firstLine(message: string): string {
  return message.split('\n').find((l) => l.trim() !== '') ?? '';
}

/** Replaces id-like URL segments and drops query / hash. */
export function normalizeUrl(url: string): string {
  const noQuery = url.split(/[?#]/)[0] ?? url;
  return noQuery
    .replace(UUID, ':id')
    .replace(/\/\d+(?=\/|$)/g, '/:id')
    .replace(/[.,;]+$/, '');
}

/** Extracts the failing locator, URL path and HTTP status from error text. */
export function extractSignals(ctx: MatchContext): Signals {
  const signals: Signals = {};
  const text = ctx.message;
  const locator =
    /^Locator:\s*(.+)$/m.exec(text) ??
    /strict mode violation:\s*(.+?)\s+resolved to/.exec(text) ??
    /waiting for ((?:getBy\w+|locator|frameLocator)\(.*)$/m.exec(text);
  if (locator?.[1]) signals.locator = locator[1].trim().slice(0, 200);
  if (ctx.url) signals.urlPath = normalizeUrl(ctx.url);
  const status =
    /Received:\s*([45]\d\d)\b/.exec(text) ??
    /\bStatus:?\s*([45]\d\d)\b/i.exec(text) ??
    /\b([45]\d\d) (?:Internal Server Error|Bad Gateway|Service Unavailable|Gateway Timeout|Not Found|Bad Request|Conflict|Unauthorized|Forbidden)\b/.exec(
      text,
    );
  if (status?.[1]) signals.httpStatus = status[1];
  return signals;
}

function skipReason(test: NormalizedTest): string | undefined {
  const a = test.annotations.find((x) => x.type === 'skip' || x.type === 'fixme');
  const reason = a?.description?.trim();
  return reason ? reason : undefined;
}

function buildFingerprint(rule: Rule, ctx: MatchContext, signals: Signals): string {
  const { test } = ctx;
  switch (rule.fingerprint ?? 'error') {
    case 'skip-reason': {
      const reason = skipReason(test);
      return `${rule.id}|${reason ? reason.toLowerCase().replace(/\s+/g, ' ') : `file:${test.file}`}`;
    }
    case 'file':
      return `${rule.id}|${test.file}`;
    case 'status':
      return `${rule.id}|${ctx.status ?? 'none'}`;
    case 'locator':
      if (signals.locator) {
        return [rule.id, test.failedHook ? `hook:${test.failedHook}` : undefined, signals.locator]
          .filter((p): p is string => Boolean(p))
          .join('|');
      }
      return buildFingerprint({ ...rule, fingerprint: 'error' }, ctx, signals);
    default: {
      const parts = [
        rule.id,
        test.failedHook ? `hook:${test.failedHook}` : undefined,
        normalizeLine(firstLine(ctx.message)),
        signals.locator,
        signals.urlPath,
        signals.httpStatus,
      ];
      return parts.filter((p): p is string => Boolean(p)).join('|');
    }
  }
}

function buildDetail(rule: Rule, ctx: MatchContext, signals: Signals): string | undefined {
  const { test } = ctx;
  const bits: string[] = [];
  const reason = skipReason(test);
  if (rule.category === 'skipped') {
    if (reason) bits.push(reason);
    else if (rule.fingerprint === 'file') bits.push(test.file);
    else if (rule.id === 'skip-not-run')
      bits.push(ctx.status === 'interrupted' ? 'interrupted' : 'not executed');
  } else {
    if (test.failedHook) bits.push(`${test.failedHook} hook`);
    if (signals.locator) bits.push(signals.locator);
    if (signals.httpStatus) bits.push(`HTTP ${signals.httpStatus}`);
    if (signals.urlPath) bits.push(signals.urlPath);
  }
  return bits.length ? truncate(bits.join(' · '), 240) : undefined;
}

function confidenceOf(rule: Rule, ctx: MatchContext): Confidence {
  if (rule.confidence) return rule.confidence;
  return ctx.message === '' && rule.category === 'failure' ? 'medium' : 'high';
}

const FALLBACK: Rule = {
  id: 'uncategorized',
  category: 'failure',
  reason: 'Uncategorized',
  name: 'Uncategorized',
  description: 'No rule matched.',
  match: {},
  severity: 'medium',
  fixHint: 'Inspect the error manually; consider adding a custom rule.',
  confidence: 'low',
};

/** Classifies tests using an ordered rule list. */
export class Classifier {
  private readonly compiled: CompiledRule[];

  constructor(rules: Rule[] = defaultRules) {
    this.compiled = rules.map(compileRule);
  }

  /** Classifies one test. Never throws; unmatched tests fall back to "Uncategorized". */
  classify(test: NormalizedTest): Classification {
    const ctx = buildContext(test);
    let rule = FALLBACK;
    let reason = FALLBACK.reason ?? FALLBACK.name;
    for (const c of this.compiled) {
      try {
        if (matches(c, ctx)) {
          rule = c.rule;
          reason =
            c.reasons.find((r) => anyMatch(r.res, ctx.message))?.label ??
            c.rule.reason ??
            c.rule.name;
          break;
        }
      } catch {
        // A faulty custom rule must not break classification.
      }
    }
    const signals = extractSignals(ctx);
    const result: Classification = {
      rule,
      reason,
      confidence: confidenceOf(rule, ctx),
      fingerprint: buildFingerprint(rule, ctx, signals),
      signals,
    };
    const detail = buildDetail(rule, ctx, signals);
    if (detail) result.detail = detail;
    if (ctx.message) result.sampleError = ctx.message;
    return result;
  }
}

/** Convenience wrapper: classify one test with the default (or given) rules. */
export function classifyTest(test: NormalizedTest, rules: Rule[] = defaultRules): Classification {
  return new Classifier(rules).classify(test);
}
