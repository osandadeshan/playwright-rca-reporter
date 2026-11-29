import { CSS, JS } from './html-assets.js';
import type { RcaReport, ReportGroup } from './report.js';
import { escapeHtml as esc, truncate } from './text.js';
import type { NormalizedAttachment, NormalizedTest } from './types.js';

export interface RenderOptions {
  /** Relative path from the report directory to the project root; used for artifact links. */
  rootRelative?: string;
}

const SAFE_PATH = /^(?![a-z][a-z0-9+.-]*:|\/|\\)/i;

/** Escapes JSON for safe embedding inside a `<script type="application/json">` block. */
export function safeJson(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

const STATUS_LABEL: Record<string, string> = {
  failure: 'Failure',
  skipped: 'Skipped',
  flaky: 'Flaky',
};

const ICON: Record<string, string> = {
  failure:
    '<svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><path d="M3.5 3.5l9 9m0-9l-9 9" stroke="currentColor" stroke-width="2" stroke-linecap="round" fill="none"/></svg>',
  skipped:
    '<svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><path d="M3 8h10" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
  flaky:
    '<svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><path d="M2 9l2.5-4 3 6 2.5-4 2 2" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" fill="none"/></svg>',
};

const THEME_BUTTON = `<button type="button" id="theme" class="theme-btn no-print" aria-label="Switch between dark and light theme" title="Switch theme">
<svg class="i-moon" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>
<svg class="i-sun" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.9 4.9l1.4 1.4m11.4 11.4l1.4 1.4M2 12h2m16 0h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg></button>`;

/** Applies the saved theme before first paint (default: dark). */
const THEME_BOOT = `try{var t=localStorage.getItem('rca-theme');document.documentElement.setAttribute('data-theme',t==='light'?'light':'dark')}catch(e){}`;

const statusBadge = (category: string): string =>
  `<span class="st st-${esc(category)}">${ICON[category] ?? ''}${esc(STATUS_LABEL[category] ?? category)}</span>`;

const sevBadge = (s: string): string => `<span class="sev sev-${esc(s)}"><i></i>${esc(s)}</span>`;

function trendBadge(g: ReportGroup): string {
  if (!g.trend) return '';
  return g.trend.status === 'new'
    ? '<span class="tr tr-new">NEW</span>'
    : `<span class="tr tr-rec">Recurring${g.trend.runsSeen > 1 ? ` · ${g.trend.runsSeen} runs` : ''}</span>`;
}

function fmtDuration(ms: number): string {
  if (ms >= 60000) return `${Math.floor(ms / 60000)}m ${Math.round((ms % 60000) / 1000)}s`;
  if (ms >= 1000) return `${(ms / 1000).toFixed(1)}s`;
  return `${Math.round(ms)}ms`;
}

const plural = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`;

function artifactLinks(test: NormalizedTest, rootRelative: string): string {
  const atts: NormalizedAttachment[] = test.final?.attachments ?? [];
  const links: string[] = [];
  for (const a of atts) {
    if (!a.path || !SAFE_PATH.test(a.path)) continue;
    const kind =
      a.name === 'trace'
        ? 'trace'
        : a.contentType.startsWith('image/')
          ? 'screenshot'
          : a.name === 'video'
            ? 'video'
            : '';
    if (!kind) continue;
    const href = `${rootRelative}/${a.path}`.replace(/^\.\//, '');
    links.push(`<a href="${esc(encodeURI(href))}" target="_blank" rel="noopener">${kind}</a>`);
  }
  return links.join(' ');
}

function testRow(t: NormalizedTest, rootRelative: string): string {
  return `<tr>
<td><code>${esc(t.file)}:${t.line}</code></td>
<td>${esc(t.titlePath.join(' › '))}</td>
<td>${esc(t.project || '-')}</td>
<td>${t.history.length}</td>
<td>${t.final ? `${t.final.duration} ms` : '-'}</td>
<td>${artifactLinks(t, rootRelative) || '-'}</td>
</tr>`;
}

function groupBlock(
  g: ReportGroup,
  tests: NormalizedTest[],
  open: boolean,
  opts: Required<RenderOptions>,
): string {
  const files = [...new Set(tests.map((t) => t.file))];
  const projects = [...new Set(tests.map((t) => t.project).filter(Boolean))];
  const search = [
    g.name,
    g.reason,
    g.detail ?? '',
    g.description,
    g.sampleError ?? '',
    ...files,
    ...tests.map((t) => t.titlePath.join(' ')),
  ]
    .join(' ')
    .toLowerCase();
  const trend = g.trend
    ? `<span class="x">${g.trend.status === 'new' ? 'New this run' : 'Recurring'} · first seen ${esc(g.trend.firstSeen.slice(0, 10))}${g.trend.previousCount !== undefined ? ` · was ${g.trend.previousCount}` : ''}</span>`
    : '';
  const tickets = g.tickets?.length
    ? `<span class="x">Tickets: ${g.tickets.map(esc).join(', ')}</span>`
    : '';
  const err = g.sampleError
    ? `<h3 style="margin-top:14px">Representative error</h3><pre>${esc(g.sampleError)}</pre>`
    : '';
  const ctx = g.aiContext
    ? `<p style="margin:0 0 8px"><button type="button" class="btn primary" data-copy="${esc(g.id)}">Copy AI fix context</button></p>
<details><summary>Context pack preview</summary><pre>${esc(g.aiContext)}</pre></details>`
    : '<p class="muted" style="margin:0">Not generated (aiContext is disabled).</p>';
  const id = esc(g.id);
  return `<tbody class="g" id="g-${id}" data-id="${id}" data-n="${g.number}" data-cat="${esc(g.category)}" data-reason="${esc(g.reason)}" data-sev="${esc(g.severity)}" data-name="${esc(g.name.toLowerCase())}" data-proj="${esc(projects.join(' '))}" data-spec="${esc(files.join('|'))}" data-search="${esc(search)}">
<tr class="row${open ? ' open' : ''}" tabindex="0" aria-expanded="${open}">
<td class="num">${g.number}</td>
<td class="c-st">${statusBadge(g.category)}</td>
<td class="c-cat"><span class="chip">${esc(g.reason)}</span></td>
<td class="cause"><b>${esc(g.name)}</b>${g.detail ? `<span class="d">${esc(g.detail)}</span>` : ''}${trend}${tickets}</td>
<td class="c-sev">${sevBadge(g.severity)}</td>
<td class="c-tr">${trendBadge(g)}</td>
<td class="cnt">${tests.length}</td>
<td class="chev"><span class="arw"></span></td>
</tr>
<tr class="detail"${open ? '' : ' hidden'}><td colspan="8">
<div class="dg">
<div><h3>Detailed description</h3><p style="margin:0">${esc(g.description)}</p>
<div class="fix"><b>Fix strategy</b><br>${esc(g.fixHint)}</div>
<p class="facts">Confidence: ${esc(g.confidence)} · Impact: ${g.impact}${g.owner ? ` · Owner: ${esc(g.owner)}` : ''} · Rule: <code>${esc(g.ruleId)}</code></p>${err}</div>
<div><h3>AI fix context</h3>${ctx}</div>
</div>
<div class="dt"><h3>Affected tests (${tests.length})</h3><div class="tw"><table class="tests">
<thead><tr><th scope="col">Spec file</th><th scope="col">Test title</th><th scope="col">Project</th><th scope="col">Retries</th><th scope="col">Duration</th><th scope="col">Artifacts</th></tr></thead>
<tbody>${tests.map((t) => testRow(t, opts.rootRelative)).join('\n')}</tbody></table></div></div>
</td></tr>
</tbody>`;
}

function option(value: string, label = value): string {
  return `<option value="${esc(value)}">${esc(label)}</option>`;
}

function ringSvg(totals: RcaReport['totals']): string {
  const R = 88;
  const C = 2 * Math.PI * R;
  const parts: Array<[number, string]> = [
    [totals.passed, 'rg-p'],
    [totals.failed, 'rg-f'],
    [totals.skipped, 'rg-s'],
    [totals.flaky, 'rg-k'],
  ];
  let offset = 0;
  const arcs = totals.total
    ? parts
        .filter(([n]) => n > 0)
        .map(([n, cls]) => {
          const len = (n / totals.total) * C;
          const arc = `<circle class="${cls}" r="${R}" cx="100" cy="100" fill="none" stroke-width="16" stroke-dasharray="${Math.max(len - 3, 1).toFixed(2)} ${C.toFixed(2)}" stroke-dashoffset="${(-offset).toFixed(2)}"/>`;
          offset += len;
          return arc;
        })
        .join('')
    : '';
  return `<svg viewBox="0 0 200 200" width="200" height="200" aria-hidden="true"><circle class="track" r="${R}" cx="100" cy="100" fill="none" stroke-width="16"/>${arcs}</svg>`;
}

function headline(report: RcaReport): { title: string; text: string } {
  const t = report.totals;
  const failureCauses = report.groups.filter((g) => g.category === 'failure').length;
  const sentences: string[] = [];
  let title: string;
  if (t.total === 0) {
    title = 'No tests were run.';
  } else if (t.failed > 0) {
    title = `${plural(t.failed, 'failure')} trace back to ${plural(failureCauses, 'root cause')}.`;
    sentences.push(`${report.summary.explainedPercent}% of failures were explained automatically.`);
  } else if (t.skipped + t.flaky > 0) {
    title = `No failures — ${t.skipped} skipped and ${t.flaky} flaky ${t.skipped + t.flaky === 1 ? 'test needs' : 'tests need'} attention.`;
  } else {
    title = `All ${plural(t.total, 'test')} passed.`;
  }
  if (t.failed > 0 && (t.skipped > 0 || t.flaky > 0)) {
    sentences.push(`${plural(t.skipped, 'test')} skipped, ${t.flaky} passed only on retry.`);
  }
  if (report.trend?.previousRunAt) {
    sentences.push(
      `Since the previous run (${report.trend.previousRunAt.slice(0, 10)}): ${report.trend.newCauses} new, ${report.trend.recurringCauses} recurring, ${report.trend.fixed.length} fixed root causes.`,
    );
  }
  return { title, text: sentences.join(' ') };
}

function kpi(cls: string, label: string, value: number, total: number, caption?: string): string {
  const pct = total > 0 ? Math.round((value / total) * 100) : 0;
  const share = cls
    ? `<span class="share"><i style="width:${total > 0 ? Math.max((value / total) * 100, value > 0 ? 1.5 : 0).toFixed(1) : '0'}%"></i></span>`
    : '';
  const sub = caption !== undefined ? esc(caption) : `<b>${pct}%</b> of all tests`;
  return `<div class="kpi ${cls}"><small>${esc(label)}</small><b class="n">${value}</b><em>${sub}</em>${share}</div>`;
}

/**
 * Renders the report as one self-contained HTML document (inline CSS / JS, no network access).
 * Dark by default with a light theme switch. All dynamic text is HTML-escaped; embedded JSON is
 * script-safe. The page is complete without JavaScript; the script only adds filtering, sorting,
 * copy / export and the theme switch.
 */
export function renderHtml(report: RcaReport, options: RenderOptions = {}): string {
  const opts: Required<RenderOptions> = { rootRelative: options.rootRelative ?? '..' };
  const byId = new Map(report.tests.map((t) => [t.id, t]));
  const resolved = report.groups.map((g) => ({
    g,
    tests: g.testIds.map((id) => byId.get(id)).filter((t): t is NormalizedTest => t !== undefined),
  }));

  const files = [...new Set(resolved.flatMap((r) => r.tests.map((t) => t.file)))].sort();
  const projects = [
    ...new Set(resolved.flatMap((r) => r.tests.map((t) => t.project)).filter(Boolean)),
  ].sort();
  const reasons = [...new Set(resolved.map((r) => r.g.reason))].sort();

  const reasonTotals = new Map<string, number>();
  for (const { g, tests } of resolved) {
    reasonTotals.set(g.reason, (reasonTotals.get(g.reason) ?? 0) + tests.length);
  }
  const reasonRows = [...reasonTotals].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const maxReason = reasonRows[0]?.[1] ?? 1;

  const clientData = {
    title: report.title,
    groups: resolved.map(({ g, tests }) => ({
      id: g.id,
      number: g.number,
      category: g.category,
      reason: g.reason,
      name: g.name,
      detail: g.detail ?? '',
      severity: g.severity,
      confidence: g.confidence,
      description: g.description,
      fixHint: g.fixHint,
      aiContext: g.aiContext ?? '',
      tests: tests.map((t) => ({
        file: t.file,
        line: t.line,
        titlePath: t.titlePath,
        project: t.project,
        retries: t.history.length,
        duration: t.final?.duration ?? 0,
      })),
    })),
  };

  const env = report.environment;
  const t = report.totals;
  const when = report.startedAt.replace('T', ' ').replace(/\.\d+Z$/, ' UTC');
  const pct = t.total > 0 ? Math.round((t.passed / t.total) * 100) : undefined;
  const hero = headline(report);
  const metaPills = [
    when,
    fmtDuration(report.durationMs),
    env.projects.length ? `projects: ${env.projects.join(', ')}` : '',
    env.baseURL ? `baseURL: ${env.baseURL}` : '',
    env.branch ? `branch: ${env.branch}` : '',
    env.commit ? `commit: ${env.commit}` : '',
    env.playwrightVersion ? `Playwright ${env.playwrightVersion}` : '',
  ].filter(Boolean);
  const envPill = [
    env.playwrightVersion ? `Playwright ${env.playwrightVersion}` : '',
    env.projects.join(', '),
    env.workers ? `${plural(env.workers, 'worker')}` : '',
  ]
    .filter(Boolean)
    .join(' · ');

  const fixed = report.trend?.fixed ?? [];
  const body = resolved.map(({ g, tests }, i) => groupBlock(g, tests, i === 0, opts)).join('\n');

  return `<!doctype html>
<html lang="en" data-theme="dark">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="dark light">
<meta name="generator" content="@maxsoftlk/playwright-rca-reporter">
<title>${esc(report.title)}</title>
<script>${THEME_BOOT}</script>
<style>${CSS}</style>
<noscript><style>tr.detail[hidden]{display:table-row}</style></noscript>
</head>
<body>
<header class="top">
<div class="logo" aria-hidden="true">R</div>
<div><h1>${esc(report.title)}</h1><div class="sub">${esc(when)} · ${esc(fmtDuration(report.durationMs))}${env.branch ? ` · ${esc(env.branch)}` : ''}</div></div>
<span class="spacer"></span>${envPill ? `<span class="pill" id="env">${esc(envPill)}</span>` : ''}${THEME_BUTTON}
</header>
<main class="wrap">
<section class="hero" aria-label="Run summary">
<div class="ring" role="img" aria-label="${pct === undefined ? 'No tests' : `${pct}% of tests passed`}">${ringSvg(t)}<div class="c"><b>${pct === undefined ? '–' : `${pct}%`}</b><span>passed</span></div></div>
<div><h2>${esc(hero.title)}</h2>${hero.text ? `<p>${esc(hero.text)}</p>` : ''}${
    fixed.length
      ? `<details id="trend"><summary>${plural(fixed.length, 'root cause')} fixed since the last run</summary><ul>${fixed.map((f) => `<li>${esc(f.name)} (${f.count})</li>`).join('')}</ul></details>`
      : ''
  }
<div class="meta">${metaPills.map((p) => `<span>${esc(p)}</span>`).join('')}</div></div>
</section>
<section class="kpis" aria-label="Totals">
${kpi('', 'Total tests', t.total, t.total, `${plural(env.projects.length || 1, 'project')} · 100%`)}
${kpi('p', 'Passed', t.passed, t.total)}
${kpi('f', 'Failed', t.failed, t.total)}
${kpi('s', 'Skipped', t.skipped, t.total)}
${kpi('k', 'Flaky', t.flaky, t.total)}
${kpi('', 'Root causes', report.summary.rootCauses, t.total, `${report.summary.explainedPercent}% of failures explained`)}
</section>
${
  reasonRows.length
    ? `<section class="cats" aria-label="Tests by category"><h2>Tests by category</h2><div class="bars">${reasonRows
        .map(
          ([name, n]) =>
            `<div class="bar"><span class="lab" title="${esc(name)}">${esc(name)}</span><span class="trk"><span class="fill" style="width:${((n / maxReason) * 100).toFixed(1)}%"></span></span><span class="val">${n}</span></div>`,
        )
        .join('')}</div></section>`
    : ''
}
<section>
<div class="tools no-print" role="search">
<label class="sr-only" for="q">Search</label><input id="q" type="search" placeholder="Search root causes, specs, titles, errors…">
<div class="seg" id="seg" role="group" aria-label="Execution status"><button type="button" class="on" data-v="" aria-pressed="true">All</button><button type="button" data-v="failure" aria-pressed="false">Failure</button><button type="button" data-v="skipped" aria-pressed="false">Skipped</button><button type="button" data-v="flaky" aria-pressed="false">Flaky</button></div>
<label class="sr-only" for="f-reason">Category</label><select id="f-reason"><option value="">All categories</option>${reasons.map((r) => option(r)).join('')}</select>
<label class="sr-only" for="f-sev">Severity</label><select id="f-sev"><option value="">All severities</option>${['critical', 'high', 'medium', 'low'].map((s) => option(s)).join('')}</select>
<label class="sr-only" for="f-proj">Project</label><select id="f-proj"><option value="">All projects</option>${projects.map((p) => option(p)).join('')}</select>
<label class="sr-only" for="f-spec">Spec</label><select id="f-spec"><option value="">All specs</option>${files.map((f) => option(f)).join('')}</select>
<label class="sr-only" for="sort">Sort</label><select id="sort"><option value="n">Sort: affected tests</option><option value="severity">Sort: severity</option><option value="name">Sort: root cause</option><option value="category">Sort: execution status</option><option value="reason">Sort: category</option></select>
<span class="count"><span id="shown">${resolved.length}</span> / ${resolved.length} causes</span>
</div>
<div class="actions no-print">
<button type="button" class="btn" id="expand">Expand all</button><button type="button" class="btn" id="collapse">Collapse all</button>
<span class="spacer"></span>
<button type="button" class="btn primary" id="copy-all">Copy all AI contexts</button>
<button type="button" class="btn" id="export-csv">CSV</button><button type="button" class="btn" id="export-json">JSON</button><button type="button" class="btn" id="export-md">Markdown</button>
<button type="button" class="btn" id="print">Print</button>
</div>
<table class="main" id="groups">
<caption class="sr-only">Root causes of failed, skipped and flaky tests</caption>
<colgroup><col style="width:46px"><col style="width:158px"><col style="width:176px"><col><col style="width:104px"><col style="width:158px"><col style="width:76px"><col style="width:34px"></colgroup>
<thead><tr><th scope="col">No</th><th scope="col">Execution Status</th><th scope="col">Category</th><th scope="col">Root Cause</th><th scope="col">Severity</th><th scope="col">Trend</th><th scope="col" style="text-align:right">Tests</th><th scope="col"><span class="sr-only">Expand</span></th></tr></thead>
${body}
</table>
<p id="empty" class="empty"${resolved.length === 0 ? '' : ' hidden'}>${resolved.length === 0 ? 'No failed, skipped or flaky tests. 🎉' : 'No root causes match the current filters.'}</p>
</section>
${report.globalErrors.length ? `<details class="glob"><summary>${report.globalErrors.length} global error(s)</summary>${report.globalErrors.map((e) => `<pre>${esc(truncate(e.message, 1500))}</pre>`).join('')}</details>` : ''}
<p class="foot">Generated by @maxsoftlk/playwright-rca-reporter · ${esc(env.os)} · Node ${esc(env.node.replace(/^v/, ''))}</p>
</main>
<script type="application/json" id="rca-data">${safeJson(clientData)}</script>
<script>${JS}</script>
</body>
</html>
`;
}
