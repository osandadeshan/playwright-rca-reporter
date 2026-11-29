// Matches ANSI CSI / OSC escape sequences.
const ANSI_PATTERN =
  // eslint-disable-next-line no-control-regex
  /[\u001B\u009B][[\]()#;?]*(?:(?:(?:[a-zA-Z\d]*(?:;[-a-zA-Z\d/#&.:=?%@~_]*)*)?\u0007)|(?:(?:\d{1,4}(?:;\d{0,4})*)?[\dA-PR-TZcf-ntqry=><~]))/g;

/** Removes ANSI escape codes from a string. */
export function stripAnsi(input: string): string {
  return input.replace(ANSI_PATTERN, '');
}

/** Truncates to `max` characters, appending a marker when cut. */
export function truncate(input: string, max: number): string {
  if (input.length <= max) return input;
  return `${input.slice(0, Math.max(0, max - 15))}\n…[truncated]`;
}

/** Converts a path to forward slashes (for stable output on Windows). */
export function toPosix(p: string): string {
  return p.replace(/\\/g, '/');
}

/** Makes a filesystem-safe slug. */
export function slugify(input: string, maxLength = 48): string {
  const s = input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return (s || 'group').slice(0, maxLength).replace(/-+$/g, '');
}

/** Escapes a string for safe inclusion in HTML text and attributes. */
export function escapeHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
