// Shared by the snapshot reporter (reporter.mjs) and the git comparison
// (compare-ref.mjs): read Vitest snapshot files, compare two snapshot values
// field by field, and render the comparison as one self-contained HTML page.

import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";

// ── reading snapshots ─────────────────────────────────────────────────────

/** A .snap file's entries, { key: serialized value }. Reads Vitest's
 *  exports[`key`] = `value`; lines as text; never evaluates the file. */
export function readSnapFile(source) {
  const entries = {};
  // a backtick string, with Vitest's escapes for `, \ and ${
  const literal = "`((?:\\\\[\\s\\S]|[^`\\\\])*)`";
  const unescape = (s) => s.replace(/\\(`|\\|\$\{)/g, "$1");
  const entry = new RegExp(`^exports\\[${literal}\\] = ${literal};$`, "gm");
  for (const m of source.matchAll(entry)) entries[unescape(m[1])] = unescape(m[2]);
  return entries;
}

const BARE = { undefined: "__undefined__", NaN: "__NaN__", Infinity: "__Infinity__" };

/** A serialized snapshot value as plain data, or undefined if it can't be read
 *  (the page then compares it line by line). */
export function parseSnapshotValue(text) {
  let json = "";
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"') {
      // copy a string literal as is
      let j = i + 1;
      while (j < text.length && text[j] !== '"') j += text[j] === "\\" ? 2 : 1;
      json += text.slice(i, j + 1);
      i = j;
    } else if (/[A-Za-z]/.test(c)) {
      const word = /^[A-Za-z]+/.exec(text.slice(i))[0];
      // older formats prefix containers: Object { ... }, Array [ ... ]
      if (word === "Object" || word === "Array") json += "";
      else if (word in BARE) json += JSON.stringify(BARE[word]);
      else if (word === "true" || word === "false" || word === "null") json += word;
      else return undefined;
      i += word.length - 1;
    } else json += c;
  }
  try {
    return JSON.parse(json.replace(/,(\s*[\]}])/g, "$1"));
  } catch {
    return undefined;
  }
}

// ── comparing ─────────────────────────────────────────────────────────────

const ID_KEYS = ["case", "label", "name", "program", "tier", "tmk", "id", "key"];

/** how an array element is named in a path: by its identifying fields where
 *  they tell the elements apart, else by position */
function elementLabels(array) {
  const labels = array.map((v) => {
    if (!v || typeof v !== "object" || Array.isArray(v)) return null;
    const ids = ID_KEYS.filter((k) => typeof v[k] === "string" || typeof v[k] === "number");
    return ids.length ? ids.map((k) => `${k}=${v[k]}`).join(", ") : null;
  });
  const unique = labels.every((l) => l !== null) && new Set(labels).size === labels.length;
  return unique ? labels : array.map((_, i) => String(i));
}

/** every leaf of a value, { "path.to[label].field": leaf } */
export function flatten(value, path = "", out = new Map()) {
  if (Array.isArray(value)) {
    if (!value.length) out.set(path, "[]");
    const labels = elementLabels(value);
    value.forEach((v, i) => flatten(v, `${path}[${labels[i]}]`, out));
  } else if (value && typeof value === "object") {
    const keys = Object.keys(value);
    if (!keys.length) out.set(path, "{}");
    for (const k of keys) flatten(value[k], path ? `${path}.${k}` : k, out);
  } else out.set(path, value);
  return out;
}

/** field-by-field changes between two snapshot values (serialized strings) */
export function compareSnapshots(beforeText, afterText) {
  const before = parseSnapshotValue(beforeText);
  const after = parseSnapshotValue(afterText);
  if (before === undefined || after === undefined) {
    // unreadable: compare line by line
    const a = beforeText.split("\n");
    const b = afterText.split("\n");
    const changes = [];
    for (let i = 0; i < Math.max(a.length, b.length); i++)
      if (a[i] !== b[i]) changes.push({ path: `line ${i + 1}`, before: a[i], after: b[i] });
    return { compared: Math.max(a.length, b.length), changes, parsed: false };
  }
  const fb = flatten(before);
  const fa = flatten(after);
  const changes = [];
  for (const path of new Set([...fb.keys(), ...fa.keys()])) {
    const b = fb.get(path);
    const a = fa.get(path);
    if (!fb.has(path)) changes.push({ path, before: undefined, after: a, kind: "added" });
    else if (!fa.has(path)) changes.push({ path, before: b, after: undefined, kind: "removed" });
    else if (!Object.is(a, b)) changes.push({ path, before: b, after: a, kind: "changed" });
  }
  return { compared: new Set([...fb.keys(), ...fa.keys()]).size, changes, parsed: true };
}

const fieldOf = (path) => path.replace(/\[[^\]]*\]/g, "").split(".").pop() || path;
const pctChange = (b, a) => (b === 0 ? null : ((a - b) / Math.abs(b)) * 100);

/** numeric changes grouped by field name, largest share of changes first */
export function fieldSummary(snapshots) {
  const byField = new Map();
  for (const s of snapshots)
    for (const c of s.changes ?? []) {
      if (typeof c.before !== "number" || typeof c.after !== "number") continue;
      const f = fieldOf(c.path);
      const e = byField.get(f) ?? { field: f, count: 0, up: 0, down: 0, pcts: [] };
      e.count++;
      c.after > c.before ? e.up++ : e.down++;
      const p = pctChange(c.before, c.after);
      if (p !== null) e.pcts.push(p);
      byField.set(f, e);
    }
  return [...byField.values()]
    .map((e) => ({
      ...e,
      meanPct: e.pcts.length ? e.pcts.reduce((s, p) => s + p, 0) / e.pcts.length : null,
      maxAbsPct: e.pcts.length ? Math.max(...e.pcts.map(Math.abs)) : null,
    }))
    .sort((x, y) => y.count - x.count);
}

// ── results ───────────────────────────────────────────────────────────────

// the key results shown for every case, parcel or total, in column order:
// [field, column heading, format]. A snapshot shows the ones it has.
const METRICS = [
  // the verdict and what decides it first, then the building and its costs
  ["level", "Verdict", "level"],
  ["max_units", "Units", "int"],
  ["units", "Units", "int"],
  ["affordable_units", "Affordable", "int"],
  ["affordable", "Affordable", "int"],
  ["rlv", "Land value (RLV)", "usd"],
  ["rlv_sqft", "RLV / sq ft", "usd2"],
  ["dev_roc", "Return on cost", "pct"],
  ["dev_target_roc", "Target ROC", "pct"],
  ["dev_levered_irr", "IRR", "pct"],
  ["dev_equity_multiple", "Equity multiple", "x"],
  ["dev_profit", "Profit", "usd"],
  ["built_floors", "Floors", "int"],
  ["parking_stalls", "Stalls", "int"],
  ["stalls", "Stalls", "int"],
  ["podium", "Podium", "int"],
  ["loading", "Loading", "int"],
  ["bicycle", "Bicycle", "int"],
  ["hard_cost", "Hard cost", "usd"],
  ["dev_cost", "Dev cost", "usd"],
  ["noi", "NOI", "usd"],
  ["gdv", "GDV", "usd"],
  ["parcels", "Parcels", "int"],
  ["strong", "Strong", "int"],
  ["marginal", "Marginal", "int"],
  ["poor", "Poor", "int"],
  ["eligible", "Eligible", "int"],
  ["ineligible", "Ineligible", "int"],
  ["not_applicable", "Not applicable", "int"],
];
const METRIC_KEYS = new Set(METRICS.map(([k]) => k));

function pickMetrics(obj) {
  const cells = {};
  for (const [k, v] of Object.entries(obj ?? {}))
    if (METRIC_KEYS.has(k) && (typeof v === "number" || typeof v === "string")) cells[k] = v;
  return cells;
}

/** how a case or parcel is named in the results table */
function recordLabel(r) {
  if (!r || typeof r !== "object") return null;
  const parts = [];
  if (r.case != null) parts.push(String(r.case));
  if (r.label != null) parts.push(String(r.label));
  if (r.tier != null) parts.push(`tier ${r.tier}`);
  const p = r.parcel ?? (r.tmk != null ? r : null);
  if (p?.tmk != null) {
    const about = [p.zone_class, p.lot_sqft != null && `${Number(p.lot_sqft).toLocaleString("en-US")} sq ft`, p.height != null && `${p.height} ft`].filter(Boolean);
    parts.push(`TMK ${p.tmk}${about.length ? ` (${about.join(", ")})` : ""}`);
  }
  if (r.setting != null) parts.push(String(r.setting));
  return parts.length ? parts.join(" · ") : null;
}

/** the key results in a snapshot value: one row per case, parcel or total */
export function resultRows(value) {
  const rows = [];
  const add = (label, cells, totals = false) => {
    if (Object.keys(cells).length) rows.push({ label: label || "Result", cells, totals });
  };
  const visit = (v, label) => {
    if (Array.isArray(v)) {
      v.forEach((x, i) => visit(x, [label, recordLabel(x) ?? `#${i + 1}`].filter(Boolean).join(" · ")));
    } else if (v && typeof v === "object") {
      if (v.output && typeof v.output === "object") add(label, { ...pickMetrics(v.output), ...pickMetrics({ level: v.level }) });
      else if (v.totals && typeof v.totals === "object") {
        add([label, "totals"].filter(Boolean).join(" · "), { ...pickMetrics(v.totals), ...pickMetrics(v.status) }, true);
        if (Array.isArray(v.parcels)) visit(v.parcels, label);
      } else add(label, pickMetrics(v));
    }
  };
  visit(value, "");
  // labels must be unique to line up before and after
  const seen = new Map();
  for (const r of rows) {
    const n = (seen.get(r.label) ?? 0) + 1;
    seen.set(r.label, n);
    if (n > 1) r.label += ` (${n})`;
  }
  return rows;
}

function fmtMetric(v, format) {
  if (typeof v !== "number") return esc(v ?? "—");
  if (!Number.isFinite(v)) return String(v);
  const money = (x, d) => `${x < 0 ? "−" : ""}$${Math.abs(x).toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d })}`;
  switch (format) {
    case "int": return v.toLocaleString("en-US", { maximumFractionDigits: 2 });
    case "usd": return money(v, 0);
    case "usd2": return money(v, 2);
    case "pct": return `${(v * 100).toFixed(2)}%`;
    case "x": return `${v.toFixed(2)}×`;
    default: return String(v);
  }
}

const levelBadge = (v) => `<span class="lvl ${esc(v)}">${esc(v)}</span>`;

function resultsTable(beforeRows, afterRows) {
  const rows = afterRows ?? beforeRows ?? [];
  if (!rows.length) return "";
  const before = new Map((beforeRows ?? []).map((r) => [r.label, r.cells]));
  const cols = METRICS.filter(([k]) => rows.some((r) => k in r.cells) || (beforeRows ?? []).some((r) => k in r.cells));
  const body = rows
    .map((r) => {
      const old = before.get(r.label);
      const cells = cols
        .map(([k, , format]) => {
          const v = r.cells[k];
          const shown = format === "level" && typeof v === "string" ? levelBadge(v) : fmtMetric(v, format);
          const b = old?.[k];
          if (!old || Object.is(b, v) || (b === undefined && v === undefined)) return `<td class="num">${shown}</td>`;
          const pct = typeof b === "number" && typeof v === "number" ? pctChange(b, v) : null;
          const dir = typeof b === "number" && typeof v === "number" ? (v > b ? "up" : "down") : "chg";
          const was = format === "level" && typeof b === "string" ? esc(b) : fmtMetric(b, format);
          return `<td class="num moved ${dir}">${shown}<small>was ${was}${pct === null ? "" : `, ${fmtPct(pct)}`}</small></td>`;
        })
        .join("");
      return `<tr${r.totals ? ' class="total"' : ""}><td class="case">${esc(r.label)}</td>${cells}</tr>`;
    })
    .join("");
  return `<div class="scroll"><table class="results"><thead><tr><th>Case</th>${cols.map(([, h]) => `<th>${esc(h)}</th>`).join("")}</tr></thead><tbody>${body}</tbody></table></div>`;
}

/** one line per snapshot: rows, units, verdicts, values changed */
function overview(snapshots) {
  const line = (rows) => {
    // a snapshot of totals only (one per TOD tier) counts each as a case
    const onlyTotals = rows.every((r) => r.totals);
    const totals = onlyTotals ? undefined : rows.find((r) => r.totals && r.cells.units != null);
    const cases = onlyTotals ? rows : rows.filter((r) => !r.totals);
    const units = totals ? totals.cells.units : cases.reduce((n, r) => n + (r.cells.max_units ?? r.cells.units ?? 0), 0);
    const levels = { strong: 0, marginal: 0, poor: 0 };
    if (totals) for (const k in levels) levels[k] = totals.cells[k] ?? 0;
    else if (onlyTotals) for (const r of cases) for (const k in levels) levels[k] += r.cells[k] ?? 0;
    else for (const r of cases) if (r.cells.level in levels) levels[r.cells.level]++;
    return { cases: cases.length, units, ...levels };
  };
  const cell = (a, b, format = "int") =>
    b === undefined || a === b ? fmtMetric(a, format) : `${fmtMetric(a, format)}<small>was ${fmtMetric(b, format)}${pctChange(b, a) === null ? "" : `, ${fmtPct(pctChange(b, a))}`}</small>`;
  const body = snapshots
    .filter((s) => s.afterRows?.length || s.beforeRows?.length)
    .map((s) => {
      const a = line(s.afterRows ?? s.beforeRows);
      const b = s.status === "changed" && s.beforeRows ? line(s.beforeRows) : {};
      const moved = (k) => (b[k] !== undefined && b[k] !== a[k] ? " moved" : "");
      return `<tr><td class="case">${esc(s.key.replace(/ 1$/, ""))}<small>${esc(s.file)}</small></td><td class="num">${a.cases}</td><td class="num${moved("units")}">${cell(a.units, b.units)}</td><td class="num${moved("strong")}">${cell(a.strong, b.strong)}</td><td class="num${moved("marginal")}">${cell(a.marginal, b.marginal)}</td><td class="num${moved("poor")}">${cell(a.poor, b.poor)}</td><td class="num">${s.changes?.length ?? 0}</td></tr>`;
    })
    .join("");
  return `<h2>Results</h2><p class="meta">Each snapshot's cases or parcels, the units they build and their verdicts. Open a snapshot below for every case's results.</p>
<div class="scroll"><table class="results"><thead><tr><th>Snapshot</th><th>Cases</th><th>Units</th><th>Strong</th><th>Marginal</th><th>Poor</th><th>Values changed</th></tr></thead><tbody>${body}</tbody></table></div>`;
}

// ── rendering ─────────────────────────────────────────────────────────────

const esc = (v) =>
  String(v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const show = (v) => (v === undefined ? "—" : typeof v === "string" ? v : JSON.stringify(v));
const fmtPct = (p) => (p === null ? "—" : `${p > 0 ? "+" : ""}${p.toFixed(2)}%`);
const MAX_ROWS = 1000;

function changeRows(changes) {
  return changes
    .slice(0, MAX_ROWS)
    .map((c) => {
      const numeric = typeof c.before === "number" && typeof c.after === "number";
      const delta = numeric ? c.after - c.before : null;
      const pct = numeric ? pctChange(c.before, c.after) : null;
      const cls = c.kind === "added" ? "add" : c.kind === "removed" ? "del" : delta > 0 ? "up" : delta < 0 ? "down" : "";
      return `<tr class="${cls}"><td class="path">${esc(c.path)}</td><td class="num">${esc(show(c.before))}</td><td class="num">${esc(show(c.after))}</td><td class="num">${delta === null ? "—" : esc(`${delta > 0 ? "+" : ""}${+delta.toPrecision(10)}`)}</td><td class="num">${fmtPct(pct)}</td></tr>`;
    })
    .join("");
}

/** The whole report as one HTML page. `snapshots`: { file, key, status, changes?,
 *  compared? }, status one of match, changed, added, removed, not run. */
export function renderReport({ title, subtitle, snapshots: input, notes = [] }) {
  // each snapshot's key results, before and after (`before` and `after` are
  // the serialized values; a snapshot that matched passes the same for both)
  const rowsOf = (text) => {
    const v = text === undefined ? undefined : parseSnapshotValue(text);
    return v === undefined ? undefined : resultRows(v);
  };
  const snapshots = input.map((s) => ({ ...s, beforeRows: rowsOf(s.before), afterRows: rowsOf(s.after) }));
  const count = (s) => snapshots.filter((x) => x.status === s).length;
  const changedValues = snapshots.reduce((n, s) => n + (s.changes?.length ?? 0), 0);
  const fields = fieldSummary(snapshots);
  const statusOrder = { changed: 0, added: 1, removed: 2, "not run": 3, match: 4 };
  const sorted = [...snapshots].sort((a, b) => statusOrder[a.status] - statusOrder[b.status] || a.file.localeCompare(b.file));
  const cards = [
    ["Snapshots", snapshots.length],
    ["Changed", count("changed")],
    ["Values changed", changedValues],
    ["Unchanged", count("match")],
    ...(count("added") ? [["Added", count("added")]] : []),
    ...(count("removed") ? [["Removed", count("removed")]] : []),
    ...(count("not run") ? [["Not run", count("not run")]] : []),
  ];
  const sections = sorted
    .map((s) => {
      const n = s.changes?.length ?? 0;
      const results = resultsTable(s.status === "changed" ? s.beforeRows : undefined, s.afterRows ?? s.beforeRows);
      const status =
        s.status === "changed"
          ? `${n} of ${s.compared} values changed${s.parsed === false ? " (compared line by line)" : ""}; moved results are highlighted.`
          : { match: "Every value matches the stored snapshot.", added: "New snapshot: nothing to compare against.", removed: "This snapshot no longer exists; its last results are shown.", "not run": "Its test didn't run, so these are the stored results, unchecked." }[s.status];
      const changes =
        s.status === "changed"
          ? `<details class="all"><summary>Every changed field (${n}${n > MAX_ROWS ? `; the first ${MAX_ROWS} shown` : ""})</summary>
             <div class="scroll"><table><thead><tr><th>Field</th><th>Before</th><th>After</th><th>Change</th><th>%</th></tr></thead><tbody>${changeRows(s.changes)}</tbody></table></div></details>`
          : "";
      const body = `<p class="meta">${status}</p>${results}${changes}`;
      return `<details class="snap ${s.status.replace(" ", "-")}"${s.status === "changed" ? " open" : ""}><summary><span class="badge">${esc(s.status)}</span> <span class="file">${esc(s.file)}</span> ${esc(s.key)}${n ? ` <span class="n">${n}</span>` : ""}</summary>${body}</details>`;
    })
    .join("\n");
  const fieldRow = (f) => `<tr><td class="path">${esc(f.field)}</td><td class="num">${f.count}</td><td class="num">${f.up}</td><td class="num">${f.down}</td><td class="num">${fmtPct(f.meanPct)}</td><td class="num">${f.maxAbsPct === null ? "—" : `${f.maxAbsPct.toFixed(2)}%`}</td></tr>`;
  const fieldHead = `<thead><tr><th>Field</th><th>Changed</th><th>Up</th><th>Down</th><th>Mean %</th><th>Largest %</th></tr></thead>`;
  const TOP_FIELDS = 15;
  const fieldTable = fields.length
    ? `<h2>Changes by field</h2><p class="meta">Numeric changes grouped by field name, across every snapshot; the ${Math.min(TOP_FIELDS, fields.length)} most often changed.</p>
       <table class="fields">${fieldHead}<tbody>${fields.slice(0, TOP_FIELDS).map(fieldRow).join("")}</tbody></table>
       ${fields.length > TOP_FIELDS ? `<details class="all"><summary>All ${fields.length} fields</summary><table class="fields">${fieldHead}<tbody>${fields.slice(TOP_FIELDS).map(fieldRow).join("")}</tbody></table></details>` : ""}`
    : "";
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<style>
:root{--bg:#fff;--fg:#1a1a1a;--muted:#666;--line:#e3e3e3;--card:#f6f6f6;--up:#e7f6ec;--down:#fdecec;--add:#e8f0fe;--del:#f3f3f3;--accent:#2563eb}
@media (prefers-color-scheme:dark){:root{--bg:#141414;--fg:#eee;--muted:#999;--line:#333;--card:#1e1e1e;--up:#123320;--down:#3a1717;--add:#16243f;--del:#222;--accent:#7aa2ff}}
*{box-sizing:border-box}body{margin:0;padding:24px 16px;background:var(--bg);color:var(--fg);font:14px/1.45 system-ui,sans-serif}
main{max-width:1100px;margin:0 auto}h1{margin:0 0 4px;font-size:22px}h2{margin:28px 0 4px;font-size:17px}.meta{color:var(--muted);margin:4px 0 10px}
.cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:10px;margin:18px 0}.card{background:var(--card);border-radius:8px;padding:10px 12px}.card b{display:block;font-size:22px}
input{width:100%;padding:8px 10px;margin:8px 0 14px;border:1px solid var(--line);border-radius:6px;background:var(--bg);color:var(--fg)}
details.snap{border:1px solid var(--line);border-radius:8px;margin:8px 0;padding:6px 10px}summary{cursor:pointer;overflow-wrap:anywhere}
.badge{display:inline-block;font-size:11px;text-transform:uppercase;letter-spacing:.04em;padding:1px 6px;border-radius:4px;background:var(--card)}
.changed .badge{background:var(--down)}.match .badge{background:var(--up)}.file{color:var(--muted)}.n{color:var(--accent);font-weight:600}
.scroll{overflow-x:auto}table{border-collapse:collapse;width:100%;font-size:13px}th,td{text-align:left;padding:4px 8px;border-bottom:1px solid var(--line);vertical-align:top}
td.num,th:not(:first-child){text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}td.path{font-family:ui-monospace,monospace;overflow-wrap:anywhere}
tr.up{background:var(--up)}tr.down{background:var(--down)}tr.add{background:var(--add)}tr.del{background:var(--del)}ul{padding-left:18px}
table.results td.case{min-width:220px;overflow-wrap:anywhere}td small{display:block;color:var(--muted);font-size:11px;font-weight:400}
td.moved{font-weight:600}td.moved.up{background:var(--up)}td.moved.down{background:var(--down)}td.moved.chg{background:var(--add)}tr.total td{font-weight:600;border-top:2px solid var(--line)}
.lvl{display:inline-block;padding:0 6px;border-radius:4px;font-size:12px}.lvl.strong{background:#22c55e33}.lvl.marginal{background:#facc1544}.lvl.poor{background:#ef444433}
details.all{margin:10px 0 4px}details.all>summary{color:var(--accent)}main{max-width:1400px}
</style></head><body><main>
<h1>${esc(title)}</h1><p class="meta">${esc(subtitle)}</p>
<div class="cards">${cards.map(([k, v]) => `<div class="card"><b>${v}</b>${esc(k)}</div>`).join("")}</div>
${notes.length ? `<ul>${notes.map((n) => `<li>${esc(n)}</li>`).join("")}</ul>` : ""}
${overview(snapshots)}
<div class="scroll">${fieldTable}</div>
<h2>Snapshots</h2><input id="q" type="search" placeholder="Filter fields or snapshots, e.g. max_units or tmk=17003028">
<div class="scroll" id="list">${sections}</div>
</main><script>
const q=document.getElementById("q");q.addEventListener("input",()=>{const t=q.value.toLowerCase();
for(const d of document.querySelectorAll("details.snap")){let any=!t||d.querySelector("summary").textContent.toLowerCase().includes(t);
for(const r of d.querySelectorAll("tbody tr")){const hit=!t||r.textContent.toLowerCase().includes(t);r.hidden=!hit;any=any||hit}d.hidden=!any;if(t&&any)d.open=true}});
</script></body></html>`;
}

/** a short markdown summary, for a CI job summary */
export function renderMarkdown({ title, snapshots }) {
  const changed = snapshots.filter((s) => s.status === "changed");
  const values = changed.reduce((n, s) => n + s.changes.length, 0);
  const lines = [`### ${title}`, ""];
  if (!changed.length && snapshots.every((s) => s.status === "match")) {
    lines.push(`All ${snapshots.length} snapshots unchanged.`);
    return lines.join("\n");
  }
  lines.push(`${changed.length} of ${snapshots.length} snapshots changed (${values} values).`, "");
  const fields = fieldSummary(snapshots).slice(0, 15);
  if (fields.length) {
    lines.push("| Field | Changed | Up | Down | Mean % |", "| --- | ---: | ---: | ---: | ---: |");
    for (const f of fields) lines.push(`| \`${f.field}\` | ${f.count} | ${f.up} | ${f.down} | ${fmtPct(f.meanPct)} |`);
  }
  for (const s of snapshots.filter((x) => x.status === "added" || x.status === "removed"))
    lines.push(`- ${s.status}: ${s.file} › ${s.key}`);
  return lines.join("\n");
}

export function writeFile(path, text) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text);
}

/** Open a report in the default browser: on a developer's machine only, never
 *  in CI, and not when REPORT_OPEN is 0 or false. Never fails the run. */
export function openInBrowser(path) {
  const off = /^(0|false|no)$/i.test(process.env.REPORT_OPEN ?? "");
  if (off || process.env.CI) return;
  const file = resolve(path);
  const [cmd, args] =
    process.platform === "darwin"
      ? ["open", [file]]
      : process.platform === "win32"
        ? ["cmd", ["/c", "start", "", file]]
        : ["xdg-open", [file]];
  try {
    const child = spawn(cmd, args, { detached: true, stdio: "ignore" });
    child.on("error", () => {}); // no browser opener installed: skip quietly
    child.unref();
  } catch {
    // opening is a convenience; the path is printed either way
  }
}
