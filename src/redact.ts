import type { Pattern } from './types.js';

const REDACTED = '[REDACTED]';

type Replacement = string | ((substring: string, ...args: string[]) => string);

/** Built-in secret patterns, applied in order (specific token formats before generic ones). */
const BUILTIN: Array<[RegExp, Replacement]> = [
  [
    /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z ]*PRIVATE KEY-----|$)/g,
    '[REDACTED_PRIVATE_KEY]',
  ],
  [/\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]*/g, '[REDACTED_JWT]'],
  [/\b(Bearer|Basic)\s+[A-Za-z0-9._~+/=-]{8,}/gi, `$1 ${REDACTED}`],
  [/\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/g, '[REDACTED_AWS_KEY]'],
  [/\b(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,})\b/g, '[REDACTED_GITHUB_TOKEN]'],
  [/\bxox[abprs]-[A-Za-z0-9-]{10,}\b/g, '[REDACTED_SLACK_TOKEN]'],
  [/\b(?:[spr]k_(?:live|test)_[A-Za-z0-9]{10,}|sk-[A-Za-z0-9_-]{20,})\b/g, '[REDACTED_API_KEY]'],
  // user:password@host inside URLs
  [/(\b[a-z][a-z0-9+.-]*:\/\/)[^\s/:@]+:[^\s/@]+@/gi, `$1${REDACTED}@`],
  // password=..., "token": "...", api_key: ..., Authorization: ...
  [
    /(["']?\b(?:pass(?:word|wd)?|pwd|secret|token|api[_-]?key|access[_-]?key|auth(?:orization)?|client[_-]?secret|cookie|session[_-]?id)["']?\s*[:=]\s*)(["']?)[^\s"',;&}\]]{3,}\2/gi,
    `$1$2${REDACTED}$2`,
  ],
  // ?token=..., &signature=...
  [
    /([?&](?:token|access_token|id_token|refresh_token|api[_-]?key|key|sig|signature|password|secret|code)=)[^&\s"'#]+/gi,
    `$1${REDACTED}`,
  ],
  [/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}\b/g, '[REDACTED_EMAIL]'],
];

function toGlobal(p: Pattern): RegExp | undefined {
  try {
    if (typeof p === 'string') return new RegExp(p, 'gi');
    return new RegExp(p.source, p.flags.includes('g') ? p.flags : `${p.flags}g`);
  } catch {
    return undefined; // an invalid user pattern must never break report generation
  }
}

/**
 * Creates a function that masks secrets (tokens, passwords, keys, emails, URL credentials).
 * `extra` patterns are applied after the built-ins; strings compile case-insensitively.
 */
export function createRedactor(extra: Pattern[] = []): (input: string) => string {
  const custom = extra.map(toGlobal).filter((r): r is RegExp => r !== undefined);
  return (input: string): string => {
    let out = input;
    for (const [re, replacement] of BUILTIN) out = out.replace(re, replacement as string);
    for (const re of custom) out = out.replace(re, REDACTED);
    return out;
  };
}
