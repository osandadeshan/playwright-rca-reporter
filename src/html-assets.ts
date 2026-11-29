/** Inline stylesheet for the report. Dark by default, light via `data-theme`; responsive and print-friendly. */
export const CSS = String.raw`
:root[data-theme=dark]{color-scheme:dark;--bg:#0b0f17;--bg2:#0f1520;--card:#131a27;--card2:#18202f;--line:#222c3d;--text:#e8ecf4;--muted:#93a0b5;--accent:#338ced;--accent-soft:rgba(51,140,237,.14);--fail:#eb6263;--skip:#fbb315;--flaky:#9887ef;--pass:#0aac23;--crit:#eb6263;--high:#f18a59;--med:#fbb315;--low:#7d8aa0;--shadow:0 1px 0 rgba(255,255,255,.03) inset,0 8px 24px rgba(0,0,0,.35);--code:#0a0e15}
:root[data-theme=light]{color-scheme:light;--bg:#f4f6fa;--bg2:#eceff5;--card:#fff;--card2:#f8f9fc;--line:#e1e5ee;--text:#151a23;--muted:#586177;--accent:#257de0;--accent-soft:rgba(37,125,224,.1);--fail:#c92d2e;--skip:#946200;--flaky:#6a4ce2;--pass:#007a14;--crit:#c92d2e;--high:#c2561f;--med:#946200;--low:#5b6475;--shadow:0 1px 2px rgba(20,30,50,.06),0 6px 18px rgba(20,30,50,.06);--code:#f1f3f8}
*{box-sizing:border-box}
html{-webkit-text-size-adjust:100%;scrollbar-gutter:stable}
body{margin:0;background:var(--bg);color:var(--text);font:14px/1.5 Inter,ui-sans-serif,system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;-webkit-font-smoothing:antialiased}
code,pre,.mono{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace}
button{font:inherit;color:inherit;cursor:pointer}
a{color:var(--accent)}
input,select{font:inherit;color:var(--text);background:var(--card);border:1px solid var(--line);border-radius:9px;padding:7px 11px}
input:focus,select:focus,button:focus-visible,tr.row:focus-visible{outline:2px solid var(--accent);outline-offset:1px}
.sr-only{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
.muted{color:var(--muted)}
.spacer{flex:1}
.theme-btn{display:inline-grid;place-items:center;width:34px;height:34px;border-radius:9px;border:1px solid var(--line);background:var(--card);color:var(--muted);padding:0}
.theme-btn:hover{color:var(--text);border-color:var(--muted)}
:root[data-theme=dark] .i-sun{display:none}:root[data-theme=light] .i-moon{display:none}
.st{display:inline-flex;align-items:center;gap:5px;font-size:12px;font-weight:600;padding:2px 9px;border-radius:999px;border:1px solid currentColor;white-space:nowrap}
.st-failure{color:var(--fail)}.st-skipped{color:var(--skip)}.st-flaky{color:var(--flaky)}
.sev{display:inline-flex;align-items:center;gap:6px;font-size:12px;text-transform:capitalize;color:var(--muted)}
.sev i{width:8px;height:8px;border-radius:50%;background:currentColor;display:inline-block}
.sev-critical i{background:var(--crit)}.sev-high i{background:var(--high)}.sev-medium i{background:var(--med)}.sev-low i{background:var(--low)}
.tr{white-space:nowrap;font-size:11px;font-weight:700;letter-spacing:.04em;padding:2px 7px;border-radius:5px}
.tr-new{background:rgba(235,98,99,.16);color:var(--fail)}.tr-rec{background:var(--accent-soft);color:var(--accent)}
.chip{display:inline-block;font-size:12px;font-weight:600;padding:2px 9px;border-radius:6px;background:var(--accent-soft);color:var(--accent);white-space:nowrap}
.btn{border:1px solid var(--line);background:var(--card2);border-radius:8px;padding:6px 12px;font-size:13px;font-weight:600}
.btn:hover{border-color:var(--accent);color:var(--accent)}
.btn.primary{background:var(--accent);border-color:var(--accent);color:#fff}.btn.primary:hover{filter:brightness(1.1);color:#fff}
pre{background:var(--code);border:1px solid var(--line);border-radius:10px;padding:12px 14px;overflow:auto;font-size:12px;line-height:1.55;margin:8px 0;white-space:pre-wrap;word-break:break-word;max-height:300px}
details>summary{cursor:pointer;color:var(--accent)}
.top{position:sticky;top:0;z-index:6;display:flex;align-items:center;gap:14px;padding:12px 28px;background:color-mix(in srgb,var(--bg) 88%,transparent);backdrop-filter:blur(10px);border-bottom:1px solid var(--line)}
.logo{width:30px;height:30px;border-radius:9px;background:linear-gradient(135deg,var(--accent),#9887ef);display:grid;place-items:center;color:#fff;font-weight:800;flex:none}
.top h1{font-size:15px;margin:0;font-weight:700;line-height:1.3}.top .sub{font-size:12px;color:var(--muted)}
.pill{font-size:12px;color:var(--muted);border:1px solid var(--line);padding:3px 10px;border-radius:999px;background:var(--card)}
.wrap{max-width:1360px;margin:0 auto;padding:24px 28px 64px}
.hero{display:grid;grid-template-columns:210px 1fr;gap:34px;align-items:center;padding:30px;border:1px solid var(--line);border-radius:20px;background:radial-gradient(900px 300px at 0% 0%,var(--accent-soft),transparent 60%),var(--card);box-shadow:var(--shadow);margin-bottom:18px}
.ring{position:relative;width:200px;height:200px}
.ring svg{transform:rotate(-90deg)}
.ring .track{stroke:var(--bg2)}.rg-p{stroke:var(--pass)}.rg-f{stroke:var(--fail)}.rg-s{stroke:var(--skip)}.rg-k{stroke:var(--flaky)}
.ring .c{position:absolute;inset:0;display:grid;place-content:center;text-align:center}
.ring .c b{font-size:44px;line-height:1;font-variant-numeric:tabular-nums}.ring .c span{font-size:12px;color:var(--muted);text-transform:uppercase;letter-spacing:.08em}
.hero h2{font-size:26px;line-height:1.25;margin:0 0 10px;letter-spacing:-.015em}
.hero p{margin:0 0 14px;color:var(--muted);max-width:66ch}
.hero details{margin:0 0 14px;color:var(--muted)}.hero details ul{margin:6px 0 0;padding-left:20px}
.meta{display:flex;gap:8px;flex-wrap:wrap}
.meta span{font-size:12px;color:var(--muted);border:1px solid var(--line);border-radius:999px;padding:3px 11px;background:var(--bg2);overflow-wrap:anywhere}
.kpis{display:grid;grid-template-columns:repeat(6,1fr);gap:12px;margin-bottom:18px}
.kpi{position:relative;overflow:hidden;background:var(--card);border:1px solid var(--line);border-radius:14px;padding:14px 16px 20px;box-shadow:var(--shadow)}
.kpi small{display:block;color:var(--muted);font-size:12px;text-transform:uppercase;letter-spacing:.06em;font-weight:600}
.kpi b.n{display:block;font-size:30px;line-height:1.15;margin-top:4px;font-variant-numeric:tabular-nums}
.kpi em{font-style:normal;font-size:12px;color:var(--muted)}.kpi em b{color:var(--text);font-weight:700}
.kpi.f b.n{color:var(--fail)}.kpi.s b.n{color:var(--skip)}.kpi.k b.n{color:var(--flaky)}.kpi.p b.n{color:var(--pass)}
.kpi .share{position:absolute;left:0;right:0;bottom:0;height:4px;background:var(--bg2)}
.kpi .share i{display:block;height:100%;border-radius:0 3px 3px 0;background:var(--text)}
.kpi.f .share i{background:var(--fail)}.kpi.s .share i{background:var(--skip)}.kpi.k .share i{background:var(--flaky)}.kpi.p .share i{background:var(--pass)}
.cats{margin:6px 0 22px}
.cats h2{font-size:13px;margin:0 0 12px;text-transform:uppercase;letter-spacing:.06em;color:var(--muted);display:flex;align-items:center;gap:12px}
.cats h2::after{content:"";flex:1;height:1px;background:var(--line)}
.bars{display:grid;grid-template-columns:1fr 1fr;gap:8px 44px}
.bar{display:grid;grid-template-columns:minmax(120px,210px) minmax(0,1fr) 30px;gap:10px;align-items:center;font-size:12.5px}
.bar .lab{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.bar .trk{height:10px;background:var(--bg2);border-radius:5px;overflow:hidden;display:block}
.bar .fill{display:block;height:100%;background:var(--accent);border-radius:0 4px 4px 0;min-width:4px}
.bar .val{text-align:right;font-variant-numeric:tabular-nums;color:var(--muted)}
.tools{display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-bottom:10px}
.tools input[type=search]{flex:1;min-width:220px}
.tools .count{color:var(--muted);font-size:12px}
.seg{display:inline-flex;border:1px solid var(--line);border-radius:9px;overflow:hidden;background:var(--card)}
.seg button{border:0;background:none;padding:7px 12px;font-size:13px;color:var(--muted);font-weight:600}
.seg button.on{background:var(--accent-soft);color:var(--accent)}
.actions{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px}
table.main{width:100%;table-layout:fixed;border-collapse:separate;border-spacing:0;background:var(--card);border:1px solid var(--line);border-radius:14px;box-shadow:var(--shadow)}
.main>thead>tr>th:first-child{border-top-left-radius:13px}.main>thead>tr>th:last-child{border-top-right-radius:13px}
.main>thead>tr>th{position:sticky;top:57px;z-index:3;background:var(--card2);text-align:left;font-size:11.5px;text-transform:uppercase;letter-spacing:.06em;color:var(--muted);padding:10px 14px;border-bottom:1px solid var(--line);white-space:nowrap}
.main>tbody>tr>td{padding:12px 14px;border-bottom:1px solid var(--line);vertical-align:top;overflow-wrap:anywhere;min-width:0}
.main>tbody:last-of-type>tr:last-child>td{border-bottom:0}
.main>tbody[hidden]{display:none}
tr.row{cursor:pointer}tr.row:hover>td{background:var(--card2)}
td.num{color:var(--muted);font-variant-numeric:tabular-nums}
.cause b{font-size:14px}.cause .d{display:block;color:var(--muted);font-size:12px;margin-top:2px;word-break:break-word}
.cause .x{display:block;color:var(--muted);font-size:12px;margin-top:2px}
td.cnt{font-weight:700;font-variant-numeric:tabular-nums;text-align:right}
td.chev{color:var(--muted);text-align:center;vertical-align:middle}
.arw{display:inline-block;width:7px;height:7px;border-right:2px solid currentColor;border-bottom:2px solid currentColor;transform:rotate(-45deg);transition:transform .15s}
tr.row:hover .arw{color:var(--text)}tr.open .arw{transform:rotate(45deg)}
.main>tbody>tr.detail>td{background:var(--bg2);padding:16px 22px 20px 60px}
tr.detail[hidden]{display:none}
.dg{display:grid;grid-template-columns:1.1fr 1fr;gap:22px}.dg>div{min-width:0}
.dg h3,.dt h3{font-size:12px;text-transform:uppercase;letter-spacing:.06em;color:var(--muted);margin:0 0 6px}
.dt{margin-top:18px}
.fix{border-left:3px solid var(--accent);background:var(--accent-soft);padding:10px 12px;border-radius:0 8px 8px 0;margin:10px 0}
.facts{color:var(--muted);font-size:12px;margin:6px 0 0}
.tw{overflow-x:auto}
table.tests{width:100%;border-collapse:collapse;font-size:12.5px;background:var(--card);border:1px solid var(--line);border-radius:10px}
table.tests th,table.tests td{padding:6px 10px;border-bottom:1px solid var(--line);text-align:left;vertical-align:top;overflow-wrap:anywhere}
table.tests th{color:var(--muted);font-weight:600;font-size:11.5px;text-transform:uppercase;letter-spacing:.05em;background:var(--card2)}
table.tests tr:last-child td{border-bottom:0}
.empty{padding:30px;text-align:center;color:var(--muted)}
.foot{margin-top:28px;color:var(--muted);font-size:12px;text-align:center}
.glob{margin-top:18px}
@media(max-width:1000px){.kpis{grid-template-columns:repeat(3,1fr)}.dg,.hero{grid-template-columns:1fr}}
@media(max-width:900px){
 .bars{grid-template-columns:1fr}
 table.main,.main>tbody,.main>tbody>tr,.main>tbody>tr>td{display:block}.main>colgroup,.main>thead{display:none}
 .main>tbody[hidden],tr.detail[hidden]{display:none}
 tr.row{display:grid;grid-template-columns:auto minmax(0,1fr) auto;grid-template-areas:"num st cnt" "cause cause cause" "cat cat cat" "sev tr tr";gap:8px 10px;padding:12px 14px;border-bottom:1px solid var(--line);align-items:center}
 .main>tbody>tr.row>td{padding:0;border:0;background:none!important}
 td.num{grid-area:num}td.c-st{grid-area:st}td.cnt{grid-area:cnt}td.cause{grid-area:cause}td.c-cat{grid-area:cat;justify-self:start}td.c-sev{grid-area:sev}td.c-tr{grid-area:tr}td.chev{display:none}
 .main>tbody>tr.detail>td{padding:14px}
 .tools input[type=search]{min-width:100%}
}
@media(max-width:700px){#env{display:none}.top{padding:10px 16px}.wrap{padding:16px 14px 48px}.hero{padding:20px}.ring{margin:0 auto}}
@media print{
 :root[data-theme]{color-scheme:light;--bg:#fff;--bg2:#f1f3f8;--card:#fff;--card2:#f8f9fc;--line:#d8dde6;--text:#111;--muted:#4b5563;--accent:#1d5fb4;--accent-soft:rgba(29,95,180,.1);--fail:#b3261e;--skip:#8a5a00;--flaky:#5b3fc4;--pass:#00700f;--shadow:none;--code:#f3f4f6}
 .top{position:static;backdrop-filter:none}.theme-btn,.tools,.actions,.no-print{display:none!important}
 .main>thead>tr>th{position:static}
 tr.detail[hidden]{display:table-row!important}
 pre{max-height:none;overflow:visible}
 .main>tbody{break-inside:avoid}
}
`;

/** Inline client script: filter, sort, expand, copy, export, theme. No dependencies. */
export const JS = String.raw`
(function(){
  'use strict';
  var data = JSON.parse(document.getElementById('rca-data').textContent || '{}');
  var table = document.getElementById('groups');
  var $ = function(id){ return document.getElementById(id); };
  var qa = function(sel, root){ return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };
  var blocks = qa('tbody.g', table);
  var groupsById = {};
  (data.groups || []).forEach(function(g){ groupsById[g.id] = g; });
  var status = '';

  function visible(){ return blocks.filter(function(b){ return !b.hidden; }); }

  function applyFilters(){
    var q = $('q').value.trim().toLowerCase();
    var reason = $('f-reason').value, sev = $('f-sev').value, proj = $('f-proj').value, spec = $('f-spec').value;
    blocks.forEach(function(b){
      var ok = true;
      if (q && b.getAttribute('data-search').indexOf(q) < 0) ok = false;
      if (status && b.getAttribute('data-cat') !== status) ok = false;
      if (reason && b.getAttribute('data-reason') !== reason) ok = false;
      if (sev && b.getAttribute('data-sev') !== sev) ok = false;
      if (proj && (' ' + b.getAttribute('data-proj') + ' ').indexOf(' ' + proj + ' ') < 0) ok = false;
      if (spec && b.getAttribute('data-spec').split('|').indexOf(spec) < 0) ok = false;
      b.hidden = !ok;
    });
    $('shown').textContent = String(visible().length);
    $('empty').hidden = visible().length !== 0 || blocks.length === 0;
  }

  var SEV = { critical: 3, high: 2, medium: 1, low: 0 };
  function applySort(){
    var how = $('sort').value;
    var sorted = blocks.slice().sort(function(a, b){
      var na = +a.getAttribute('data-n'), nb = +b.getAttribute('data-n');
      if (how === 'severity') return (SEV[b.getAttribute('data-sev')] - SEV[a.getAttribute('data-sev')]) || (na - nb);
      if (how === 'name') return a.getAttribute('data-name').localeCompare(b.getAttribute('data-name')) || (na - nb);
      if (how === 'reason') return a.getAttribute('data-reason').localeCompare(b.getAttribute('data-reason')) || (na - nb);
      if (how === 'category') return a.getAttribute('data-cat').localeCompare(b.getAttribute('data-cat')) || (na - nb);
      return na - nb;
    });
    sorted.forEach(function(b){ table.appendChild(b); });
  }

  function setRow(block, open){
    var row = block.querySelector('tr.row'), det = block.querySelector('tr.detail');
    row.classList.toggle('open', open);
    row.setAttribute('aria-expanded', String(open));
    det.hidden = !open;
  }
  function setAll(open){ blocks.forEach(function(b){ setRow(b, open); }); }

  function copyText(text, btn){
    function done(ok){
      if (!btn) return;
      var old = btn.getAttribute('data-label') || btn.textContent;
      btn.setAttribute('data-label', old);
      btn.textContent = ok ? 'Copied!' : 'Copy failed';
      setTimeout(function(){ btn.textContent = old; }, 1500);
    }
    function fallback(){
      var ta = document.createElement('textarea');
      ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      var ok = false;
      try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
      document.body.removeChild(ta); done(ok);
    }
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(function(){ done(true); }, fallback);
    } else { fallback(); }
  }

  function download(name, mime, content){
    var blob = new Blob([content], { type: mime });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(function(){ URL.revokeObjectURL(a.href); }, 1000);
  }

  function selected(){
    return visible().map(function(b){ return groupsById[b.getAttribute('data-id')]; }).filter(Boolean);
  }
  function csvCell(v){
    var s = String(v == null ? '' : v);
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;          // neutralize spreadsheet formulas
    return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }
  function exportCsv(){
    var head = ['group','execution_status','category','root_cause','severity','confidence','spec_file','line','test_title','project','retries','duration_ms'];
    var lines = [head.join(',')];
    selected().forEach(function(g){
      g.tests.forEach(function(t){
        lines.push([g.number,g.category,g.reason,g.name,g.severity,g.confidence,t.file,t.line,t.titlePath.join(' > '),t.project,t.retries,t.duration].map(csvCell).join(','));
      });
    });
    download('rca-report.csv', 'text/csv', lines.join('\n') + '\n');
  }
  function exportJson(){
    download('rca-groups.json', 'application/json', JSON.stringify(selected(), null, 2));
  }
  function exportMd(){
    var out = ['# ' + (data.title || 'RCA report'), ''];
    selected().forEach(function(g){
      out.push('## ' + g.number + '. ' + g.name + ' (' + g.reason + ', ' + g.category + ', ' + g.severity + ', ' + g.tests.length + ' tests)');
      if (g.detail) out.push('', '_' + g.detail + '_');
      out.push('', g.description, '', '**Fix:** ' + g.fixHint, '', '| Spec | Test | Project |', '|---|---|---|');
      g.tests.forEach(function(t){
        out.push('| ' + (t.file + ':' + t.line).replace(/\|/g, '\\|') + ' | ' + t.titlePath.join(' > ').replace(/\|/g, '\\|') + ' | ' + t.project + ' |');
      });
      out.push('');
    });
    download('rca-report.md', 'text/markdown', out.join('\n'));
  }

  $('q').addEventListener('input', applyFilters);
  ['f-reason','f-sev','f-proj','f-spec'].forEach(function(id){ $(id).addEventListener('change', applyFilters); });
  $('sort').addEventListener('change', applySort);
  $('seg').addEventListener('click', function(e){
    var b = e.target.closest ? e.target.closest('button') : null;
    if (!b) return;
    status = b.getAttribute('data-v') || '';
    qa('button', $('seg')).forEach(function(x){ x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', String(x === b)); });
    applyFilters();
  });
  $('expand').addEventListener('click', function(){ setAll(true); });
  $('collapse').addEventListener('click', function(){ setAll(false); });
  $('copy-all').addEventListener('click', function(e){
    var parts = selected().map(function(g){ return g.aiContext || ''; }).filter(Boolean);
    copyText(parts.join('\n\n---\n\n'), e.currentTarget);
  });
  $('export-csv').addEventListener('click', exportCsv);
  $('export-json').addEventListener('click', exportJson);
  $('export-md').addEventListener('click', exportMd);
  $('print').addEventListener('click', function(){ window.print(); });

  table.addEventListener('click', function(e){
    var btn = e.target.closest ? e.target.closest('button[data-copy]') : null;
    if (btn) {
      var g = groupsById[btn.getAttribute('data-copy')];
      if (g && g.aiContext) copyText(g.aiContext, btn);
      return;
    }
    if (e.target.closest && e.target.closest('a,button,summary,pre')) return;
    var row = e.target.closest ? e.target.closest('tr.row') : null;
    if (row) setRow(row.parentNode, !row.classList.contains('open'));
  });
  table.addEventListener('keydown', function(e){
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches && e.target.matches('tr.row')) {
      e.preventDefault();
      setRow(e.target.parentNode, !e.target.classList.contains('open'));
    }
  });

  var root = document.documentElement;
  function setTheme(t){ root.setAttribute('data-theme', t); try { localStorage.setItem('rca-theme', t); } catch (e) {} }
  var saved = null;
  try { saved = localStorage.getItem('rca-theme'); } catch (e) {}
  root.setAttribute('data-theme', saved === 'light' ? 'light' : 'dark');
  $('theme').addEventListener('click', function(){ setTheme(root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark'); });

  applyFilters();
})();
`;
