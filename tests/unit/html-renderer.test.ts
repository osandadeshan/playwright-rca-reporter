import { JSDOM } from 'jsdom';
import { describe, expect, it, vi } from 'vitest';
import { groupTests } from '../../src/grouping.js';
import { JS } from '../../src/html-assets.js';
import { renderHtml, safeJson } from '../../src/html-renderer.js';
import { buildReport, type RcaReport } from '../../src/report.js';
import { SCHEMA_VERSION, type NormalizedTest, type RunData } from '../../src/types.js';
import { sample } from '../helpers/builders.js';

const locatorMsg = (loc: string): string =>
  `Error: expect(locator).toBeVisible() failed\n\nLocator: ${loc}\nExpected: visible\nReceived: <element(s) not found>`;

function makeReport(
  tests: NormalizedTest[],
  title = 'Test Failure & Skip Root-Cause Analysis',
): RcaReport {
  const run: RunData = {
    schemaVersion: SCHEMA_VERSION,
    startedAt: '2025-01-02T03:04:05.000Z',
    durationMs: 12345,
    status: 'failed',
    environment: {
      node: 'v20',
      os: 'linux',
      projects: ['chromium', 'firefox'],
      workers: 2,
      ci: true,
      branch: 'main',
      commit: 'abc123',
    },
    totals: { total: tests.length, passed: 0, failed: tests.length, skipped: 0, flaky: 0 },
    tests,
    globalErrors: [],
  };
  const groups = groupTests(tests);
  const ctx = new Map(groups.map((g) => [g.id, `# AI context for ${g.name}`]));
  return buildReport(run, groups, title, { aiContexts: ctx });
}

const TESTS = [
  sample({
    id: '1',
    file: 'tests/cart.spec.ts',
    message: locatorMsg("getByTestId('buy')"),
    project: 'chromium',
  }),
  sample({
    id: '2',
    file: 'tests/cart.spec.ts',
    message: locatorMsg("getByTestId('buy')"),
    project: 'firefox',
    line: 30,
  }),
  sample({
    id: '3',
    file: 'tests/pay.spec.ts',
    message: 'Error: page.goto: net::ERR_NAME_NOT_RESOLVED at https://x.io/',
  }),
  sample({
    id: '4',
    file: 'tests/pay.spec.ts',
    outcome: 'skipped',
    annotations: [{ type: 'skip' }],
  }),
];

function load(report: RcaReport): JSDOM {
  const html = renderHtml(report);
  return new JSDOM(html, { runScripts: 'dangerously', url: 'https://localhost/' });
}

describe('renderHtml', () => {
  const report = makeReport(TESTS);
  const html = renderHtml(report);

  it('has the required columns, detail sections and a header summary', () => {
    for (const col of [
      'No',
      'Execution Status',
      'Category',
      'Root Cause',
      'Severity',
      'Trend',
      'Tests',
    ]) {
      expect(html).toMatch(new RegExp(`<th scope="col"[^>]*>${col}</th>`));
    }
    for (const col of ['Spec file', 'Test title', 'Project', 'Retries', 'Duration', 'Artifacts']) {
      expect(html).toContain(`<th scope="col">${col}</th>`);
    }
    for (const heading of ['Detailed description', 'Affected tests (', 'AI fix context']) {
      expect(html).toContain(heading);
    }
    expect(html).toContain('Root causes');
    expect(html).toContain('of failures explained');
    expect(html).toContain('branch: main');
    expect(html).toContain('tests/cart.spec.ts:10');
  });

  it('is dark by default and ships a theme switch', () => {
    expect(html).toContain('<html lang="en" data-theme="dark">');
    expect(html).toContain('id="theme"');
    expect(html).toContain(':root[data-theme=light]');
  });

  it('renders the hero, KPI percentages and the tests-by-category chart', () => {
    expect(html).toContain('class="hero"');
    expect(html).toMatch(/<h2>\d+ failures? trace back to \d+ root causes?\.<\/h2>/);
    expect(html).toMatch(/<b>\d+%<\/b> of all tests/);
    expect(html).toContain('Tests by category');
    expect(html).toContain('<span class="lab" title="Locator change">Locator change</span>');
    expect(html).toContain('<span class="chip">Locator change</span>');
  });

  it('phrases the hero for all-green and skip-only runs', () => {
    const green = makeReport([]);
    green.totals = { total: 5, passed: 5, failed: 0, skipped: 0, flaky: 0 };
    expect(renderHtml(green)).toContain('All 5 tests passed.');
    const skips = makeReport([
      sample({ id: 's', outcome: 'skipped', annotations: [{ type: 'skip' }] }),
    ]);
    skips.totals = { total: 3, passed: 2, failed: 0, skipped: 1, flaky: 0 };
    expect(renderHtml(skips)).toContain(
      'No failures — 1 skipped and 0 flaky test needs attention.',
    );
  });

  it('is self-contained: no external scripts, styles, images or URLs in tags', () => {
    expect(html).not.toMatch(/<script[^>]+src=/i);
    expect(html).not.toMatch(/<link[^>]+href=/i);
    expect(html).not.toMatch(/@import|url\(\s*['"]?https?:/i);
    expect(html).not.toMatch(/<img[^>]+src=["']https?:/i);
  });

  it('client script is syntactically valid', () => {
    expect(() => new Function(JS)).not.toThrow();
  });

  it('is deterministic', () => {
    expect(renderHtml(makeReport(TESTS))).toBe(html);
  });

  it('escapes hostile content everywhere (XSS)', () => {
    const evil = '<img src=x onerror=alert(1)>"\'</script><script>alert(2)</script>';
    const r = makeReport(
      [
        sample({
          id: 'x',
          title: evil,
          describes: [evil],
          file: `tests/${evil}.spec.ts`,
          message: `Error: ${evil}`,
          project: evil,
        }),
      ],
      evil,
    );
    r.groups[0]!.detail = evil;
    r.groups[0]!.aiContext = evil;
    const out = renderHtml(r);
    expect(out).not.toContain('<img src=x');
    expect(out).not.toContain('<script>alert(2)');
    const dom = new JSDOM(out);
    expect(dom.window.document.querySelectorAll('img').length).toBe(0);
    expect(dom.window.document.querySelectorAll('script').length).toBe(3);
    const data = JSON.parse(dom.window.document.getElementById('rca-data')!.textContent!) as {
      title: string;
    };
    expect(data.title).toBe(evil);
  });

  it('safeJson escapes angle brackets, ampersands and line separators', () => {
    const input = { a: '</script><b>&\u2028\u2029' };
    const s = safeJson(input);
    expect(s).not.toMatch(/[<>&\u2028\u2029]/);
    expect(JSON.parse(s)).toEqual(input);
  });

  it('only links relative artifact paths', () => {
    const t = sample({ id: 'a', message: 'Error: boom' });
    t.final!.attachments = [
      { name: 'screenshot', contentType: 'image/png', path: 'test-results/a/shot.png' },
      { name: 'trace', contentType: 'application/zip', path: 'javascript:alert(1)' },
      { name: 'video', contentType: 'video/webm', path: '/etc/passwd' },
    ];
    const out = renderHtml(makeReport([t]), { rootRelative: '..' });
    expect(out).toContain('href="../test-results/a/shot.png"');
    expect(out).not.toContain('javascript:alert');
    expect(out).not.toContain('/etc/passwd');
  });

  it('renders an empty-state when there is nothing to report', () => {
    const out = renderHtml(makeReport([]));
    expect(out).toContain('No failed, skipped or flaky tests.');
  });
});

describe('client behaviour (jsdom)', () => {
  const report = makeReport(TESTS);

  it('filters by search text, execution status and spec; updates the counter', () => {
    const dom = load(report);
    const d = dom.window.document;
    const visible = (): number => d.querySelectorAll('tbody.g:not([hidden])').length;
    expect(visible()).toBe(3);

    const q = d.getElementById('q') as HTMLInputElement;
    q.value = 'getByTestId';
    q.dispatchEvent(new dom.window.Event('input'));
    expect(visible()).toBe(1);
    expect(d.getElementById('shown')!.textContent).toBe('1');

    q.value = '';
    q.dispatchEvent(new dom.window.Event('input'));
    (d.querySelector('#seg button[data-v="skipped"]') as HTMLButtonElement).dispatchEvent(
      new dom.window.MouseEvent('click', { bubbles: true }),
    );
    expect(visible()).toBe(1);

    (d.querySelector('#seg button[data-v=""]') as HTMLButtonElement).dispatchEvent(
      new dom.window.MouseEvent('click', { bubbles: true }),
    );
    const spec = d.getElementById('f-spec') as HTMLSelectElement;
    spec.value = 'tests/pay.spec.ts';
    spec.dispatchEvent(new dom.window.Event('change'));
    expect(visible()).toBe(2);

    const reason = d.getElementById('f-reason') as HTMLSelectElement;
    reason.value = 'Skipped (no reason)';
    reason.dispatchEvent(new dom.window.Event('change'));
    expect(visible()).toBe(1);

    q.value = 'no-such-thing';
    q.dispatchEvent(new dom.window.Event('input'));
    expect((d.getElementById('empty') as HTMLElement).hidden).toBe(false);
  });

  it('sorts groups (rows stay paired with their details)', () => {
    const dom = load(report);
    const d = dom.window.document;
    const sort = d.getElementById('sort') as HTMLSelectElement;
    sort.value = 'name';
    sort.dispatchEvent(new dom.window.Event('change'));
    const blocks = [...d.querySelectorAll('tbody.g')];
    const names = blocks.map((r) => r.getAttribute('data-name')!);
    expect(names).toEqual([...names].sort());
    for (const b of blocks) {
      expect(b.querySelectorAll(':scope > tr').length).toBe(2);
    }
  });

  it('toggles a row in place without rebuilding the table', () => {
    const dom = load(report);
    const d = dom.window.document;
    const blocks = [...d.querySelectorAll('tbody.g')];
    const second = blocks[1]!;
    const row = second.querySelector('tr.row') as HTMLElement;
    const detail = second.querySelector('tr.detail') as HTMLElement;
    expect(detail.hidden).toBe(true);
    row.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }));
    expect(detail.hidden).toBe(false);
    expect(row.getAttribute('aria-expanded')).toBe('true');
    row.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }));
    expect(detail.hidden).toBe(true);
    expect([...d.querySelectorAll('tbody.g')]).toEqual(blocks);
  });

  it('expands and collapses all details', () => {
    const dom = load(report);
    const d = dom.window.document;
    d.getElementById('collapse')!.dispatchEvent(new dom.window.Event('click'));
    expect(d.querySelectorAll('tr.detail:not([hidden])').length).toBe(0);
    expect(d.querySelectorAll('tr.row.open').length).toBe(0);
    d.getElementById('expand')!.dispatchEvent(new dom.window.Event('click'));
    expect(d.querySelectorAll('tr.detail[hidden]').length).toBe(0);
    expect(d.querySelectorAll('tr.row.open').length).toBe(3);
  });

  it('switches between dark and light and remembers the choice', () => {
    const dom = load(report);
    const d = dom.window.document;
    expect(d.documentElement.getAttribute('data-theme')).toBe('dark');
    d.getElementById('theme')!.dispatchEvent(new dom.window.Event('click'));
    expect(d.documentElement.getAttribute('data-theme')).toBe('light');
    expect(dom.window.localStorage.getItem('rca-theme')).toBe('light');
    d.getElementById('theme')!.dispatchEvent(new dom.window.Event('click'));
    expect(d.documentElement.getAttribute('data-theme')).toBe('dark');
  });

  it('copies a group context and all visible contexts (offline fallback)', () => {
    const dom = load(report);
    const d = dom.window.document;
    const exec = vi.fn(() => true);
    (d as unknown as { execCommand: typeof exec }).execCommand = exec;
    let copied = '';
    exec.mockImplementation(() => {
      copied = (d.querySelector('textarea') as HTMLTextAreaElement).value;
      return true;
    });
    const btn = d.querySelector('button[data-copy]') as HTMLButtonElement;
    btn.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }));
    expect(copied).toMatch(/^# AI context for /);
    expect(btn.textContent).toBe('Copied!');

    d.getElementById('copy-all')!.dispatchEvent(new dom.window.Event('click'));
    expect(copied.split('\n\n---\n\n')).toHaveLength(3);
  });

  it('exports CSV with formula injection neutralized', () => {
    const t = sample({ id: 'f', title: '=HYPERLINK("http://evil")', message: 'Error: boom' });
    const dom = load(makeReport([t]));
    const d = dom.window.document;
    let blobText = '';
    const win = dom.window as unknown as {
      Blob: typeof Blob;
      URL: { createObjectURL: (b: Blob) => string; revokeObjectURL: () => void };
    };
    win.Blob = class FakeBlob {
      constructor(parts: string[]) {
        blobText = parts.join('');
      }
    } as unknown as typeof Blob;
    win.URL.createObjectURL = () => 'blob:x';
    win.URL.revokeObjectURL = () => undefined;
    (dom.window.HTMLAnchorElement.prototype as unknown as { click: () => void }).click = () =>
      undefined;
    d.getElementById('export-csv')!.dispatchEvent(new dom.window.Event('click'));
    expect(blobText.split('\n')[0]).toContain('spec_file');
    expect(blobText).toContain(`"'=HYPERLINK(""http://evil"")"`);
    expect(blobText).not.toMatch(/,=HYPERLINK/);
  });
});
