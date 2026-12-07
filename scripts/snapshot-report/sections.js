// The test report's sections other than the snapshots: what is notable in the
// run, every test's result, and npm audit. HTML for the page, markdown for the
// CI job summary.

import { esc } from "./lib.js";
import { SEVERITIES } from "./security.js";

const fmtMs = (ms) =>
  ms == null
    ? "—"
    : ms >= 1000
      ? `${(ms / 1000).toFixed(2)} s`
      : `${Math.round(ms)} ms`;
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const link = (url, text) =>
  url ? `<a href="${esc(url)}">${esc(text)}</a>` : esc(text);
const sevBadge = (s) => `<span class="sev ${esc(s)}">${esc(s)}</span>`;
const stateBadge = (s) => `<span class="st ${esc(s)}">${esc(s)}</span>`;

// ── what is notable ───────────────────────────────────────────────────────

// Bun's test runner names snapshots without Vitest's " > ": a `bun test` run
// appends a second copy of every snapshot that no Vitest test reads
const isBunKey = (key) => !key.includes(" > ");

function sevCounts(findings) {
  const c = Object.fromEntries(SEVERITIES.map((s) => [s, 0]));
  for (const f of findings) c[f.severity]++;
  return SEVERITIES.filter((s) => c[s])
    .map((s) => `${c[s]} ${s}`)
    .join(", ");
}

/** the run's notable results, worst first: { level: bad|warn|ok|info, text } */
export function notable({ tests, snapshots = [], security }) {
  const out = [];
  if (tests) {
    const failed = tests.modules.flatMap((m) =>
      m.tests.filter((t) => t.state === "failed"),
    );
    const other = failed.filter((t) => !t.errors.every((e) => e.snapshot));
    if (other.length)
      out.push({
        level: "bad",
        text: `${plural(other.length, "test")} failed: ${other
          .slice(0, 5)
          .map((t) => t.name)
          .join("; ")}${other.length > 5 ? "; …" : ""}`,
      });
    const broken = tests.modules.filter((m) => m.error);
    if (broken.length)
      out.push({
        level: "bad",
        text: `${plural(broken.length, "test file")} couldn't run: ${broken.map((m) => m.file).join(", ")}`,
      });
    if (tests.unhandled.length)
      out.push({
        level: "bad",
        text: `${plural(tests.unhandled.length, "unhandled error")} during the run`,
      });
    const bunCopies = snapshots.filter(
      (s) => s.status === "not run" && isBunKey(s.key),
    ).length;
    if (bunCopies)
      out.push({
        level: "warn",
        text: `${plural(bunCopies, "snapshot")} written by \`bun test\` (Bun's runner, not Vitest).`,
      });
    const changed = snapshots.filter((s) => s.status === "changed").length;
    if (changed)
      out.push({
        level: "warn",
        text: `${changed} of ${snapshots.length} snapshots changed.`,
      });
    const skipped = tests.counts.skipped + tests.counts.todo;
    if (skipped)
      out.push({
        level: "warn",
        text: `${plural(skipped, "test")} skipped or todo`,
      });
    const slow = tests.modules.flatMap((m) => m.tests.filter((t) => t.slow));
    if (slow.length)
      out.push({
        level: "warn",
        text: `${plural(slow.length, "slow test")} (over ${fmtMs(tests.slowThreshold)})`,
      });
    if (tests.logs.some((l) => l.type === "stderr"))
      out.push({
        level: "warn",
        text: `stderr: ${
          tests.logs
            .find((l) => l.type === "stderr")
            .content.trim()
            .split("\n")[0]
        }${tests.logs.filter((l) => l.type === "stderr").length > 1 ? ` (+${tests.logs.filter((l) => l.type === "stderr").length - 1} more)` : ""}`,
      });
    if (!failed.length && !broken.length && !tests.unhandled.length)
      out.push({ level: "ok", text: `${tests.counts.passed} tests passed.` });
  }
  if (security?.skipped)
    out.push({
      level: "info",
      text: `Security checks skipped (${security.skipped}).`,
    });
  else if (security) {
    const { audit } = security;
    if (audit.status === "ok") {
      const runtime = audit.findings.filter((f) => f.scope === "runtime");
      const pkgs = [...new Set(audit.findings.map((f) => f.package))];
      if (runtime.length)
        out.push({
          level: "bad",
          text: `npm audit: ${sevCounts(runtime)} in runtime dependencies. The published package is affected.`,
        });
      if (audit.findings.length > runtime.length) {
        const dev = audit.findings.filter((f) => f.scope !== "runtime");
        out.push({
          level: dev.some(
            (f) => f.severity === "critical" || f.severity === "high",
          )
            ? "warn"
            : "info",
          text: `npm audit: ${sevCounts(dev)} in dev dependencies (${pkgs.filter((p) => dev.some((f) => f.package === p)).join(", ")}).`,
        });
      }
      if (!audit.findings.length)
        out.push({ level: "ok", text: "npm audit: nothing found." });
    }
    if (audit.status === "unavailable")
      out.push({
        level: "info",
        text: `npm audit: not checked. ${audit.reason}`,
      });
  }
  const order = { bad: 0, warn: 1, info: 2, ok: 3 };
  return out.sort((a, b) => order[a.level] - order[b.level]);
}

export function renderNotable(items) {
  // the summary table already says what passed
  const issues = items.filter((n) => n.level !== "ok");
  const word = { bad: "error", warn: "warning", info: "note" };
  return `<h2>Issues</h2>${
    issues.length
      ? `<ul class="notes">${issues.map((n) => `<li><span class="lv ${n.level}">${word[n.level]}</span>${esc(n.text)}</li>`).join("")}</ul>`
      : `<p>None.</p>`
  }`;
}

/** the key/value table at the top of the page */
export function renderSummary({ tests, snapshots = [], security }) {
  const rows = [];
  const st = (cls, text) => `<span class="st ${cls}">${esc(text)}</span>`;
  if (tests) {
    const c = tests.counts;
    rows.push([
      "Tests",
      `${c.passed} passed, ${c.failed ? st("failed", `${c.failed} failed`) : "0 failed"}${c.skipped + c.todo ? `, ${c.skipped + c.todo} skipped` : ""} <span class="meta">· ${tests.modules.length} files, ${fmtMs(tests.duration)}</span>`,
    ]);
  }
  if (snapshots.length) {
    const n = (s) => snapshots.filter((x) => x.status === s).length;
    const values = snapshots.reduce((t, x) => t + (x.changes?.length ?? 0), 0);
    rows.push([
      "Snapshots",
      n("changed")
        ? `<span class="lv warn">${n("changed")} changed</span> (${plural(values, "value")}), ${n("match")} unchanged`
        : `${n("match")} unchanged${n("not run") ? `, ${n("not run")} not checked` : ""}`,
    ]);
  }
  if (security?.skipped)
    rows.push([
      "npm audit",
      `<span class="meta">skipped (${esc(security.skipped)})</span>`,
    ]);
  else if (security) {
    const s = security.audit;
    let v;
    if (s.status !== "ok") v = `<span class="meta">not checked</span>`;
    else if (!s.findings.length) v = "nothing found";
    else {
      const dev = s.findings.every((f) => f.scope === "development");
      v = `${SEVERITIES.filter((x) => s.findings.some((f) => f.severity === x))
        .map(
          (x) =>
            `<span class="sev ${x}">${s.findings.filter((f) => f.severity === x).length} ${x}</span>`,
        )
        .join(
          ", ",
        )}${dev ? ' <span class="meta">· dev dependencies only</span>' : ""}`;
    }
    rows.push(["npm audit", v]);
  }
  return `<table class="kv"><tbody>${rows.map(([k, v]) => `<tr><th>${esc(k)}</th><td>${v}</td></tr>`).join("")}</tbody></table>`;
}

// ── tests ─────────────────────────────────────────────────────────────────

function errorBlock(e) {
  return `<div class="err"><b>${esc(e.name ?? "Error")}</b>: ${esc(e.message)}${e.snapshot ? ' <span class="meta">(diff under Snapshots)</span>' : ""}${e.stack && !e.snapshot ? `<pre>${esc(e.stack)}</pre>` : ""}${e.diff && !e.snapshot ? `<pre>${esc(e.diff)}</pre>` : ""}</div>`;
}

export function renderTests(tests) {
  if (!tests) return "";
  const fileRows = tests.modules
    .map(
      (m) =>
        `<tr><td class="path">${esc(m.file)}</td><td>${stateBadge(m.state)}</td><td class="num">${m.tests.length}</td><td class="num">${m.counts.passed}</td><td class="num${m.counts.failed ? " bad" : ""}">${m.counts.failed}</td><td class="num">${m.counts.skipped + m.counts.todo}</td><td class="num">${m.snapshots ?? "—"}</td><td class="num">${fmtMs(m.duration)}</td></tr>`,
    )
    .join("");
  const failures = tests.modules.flatMap((m) =>
    m.tests
      .filter((t) => t.state === "failed")
      .map((t) => ({ ...t, file: m.file })),
  );
  const failureHtml = failures.length
    ? `<h3>Failures (${failures.length})</h3>${failures.map((t) => `<details class="fail" open><summary>${stateBadge("failed")} <span class="file">${esc(t.file)}</span> ${esc(t.name)}</summary>${t.errors.map(errorBlock).join("")}</details>`).join("")}`
    : "";
  const brokenHtml = tests.modules
    .filter((m) => m.error)
    .map(
      (m) =>
        `<details class="fail" open><summary>${stateBadge("failed")} <span class="file">${esc(m.file)}</span> couldn't run</summary>${m.error.map(errorBlock).join("")}</details>`,
    )
    .join("");
  const unhandledHtml = tests.unhandled.length
    ? `<h3>Unhandled errors (${tests.unhandled.length})</h3>${tests.unhandled.map(errorBlock).join("")}`
    : "";
  const slowest = tests.modules
    .flatMap((m) => m.tests.map((t) => ({ ...t, file: m.file })))
    .filter((t) => t.duration != null)
    .sort((a, b) => b.duration - a.duration)
    .slice(0, 10);
  const slowHtml = slowest.length
    ? `<details class="all"><summary>Slowest tests</summary><table><thead><tr><th>Test</th><th>File</th><th>Time</th></tr></thead><tbody>${slowest.map((t) => `<tr><td>${esc(t.name)}</td><td class="path">${esc(t.file)}</td><td class="num">${fmtMs(t.duration)}</td></tr>`).join("")}</tbody></table></details>`
    : "";
  const logsHtml = tests.logs.length
    ? `<details class="all"${tests.logs.some((l) => l.type === "stderr") ? " open" : ""}><summary>Console output (${tests.logs.length})</summary><table><thead><tr><th>Stream</th><th>Where</th><th>Output</th></tr></thead><tbody>${tests.logs.map((l) => `<tr${l.type === "stderr" ? ' class="down"' : ""}><td>${esc(l.type)}</td><td class="path">${esc(l.where)}</td><td><pre>${esc(l.content.trimEnd())}</pre></td></tr>`).join("")}</tbody></table></details>`
    : "";
  const everyTest = tests.modules
    .map(
      (m) =>
        `<details class="snap tests"><summary>${stateBadge(m.state)} <span class="file">${esc(m.file)}</span> <span class="meta">${m.tests.length} tests, ${fmtMs(m.duration)}</span></summary><div class="scroll"><table><thead><tr><th>Test</th><th>Result</th><th>Time</th></tr></thead><tbody>${m.tests
          .map(
            (t) =>
              `<tr${t.state === "failed" ? ' class="down"' : ""}><td>${esc(t.name)}${t.note ? `<small>${esc(t.note)}</small>` : ""}</td><td class="num">${stateBadge(t.mode === "todo" ? "todo" : t.state)}</td><td class="num">${fmtMs(t.duration)}</td></tr>`,
          )
          .join("")}</tbody></table></div></details>`,
    )
    .join("");
  return `<h2>Tests</h2>
<div class="scroll"><table class="results"><thead><tr><th>File</th><th>Result</th><th>Tests</th><th>Passed</th><th>Failed</th><th>Skipped</th><th>Snapshots</th><th>Time</th></tr></thead><tbody>${fileRows}</tbody></table></div>
${brokenHtml}${failureHtml}${unhandledHtml}${slowHtml}${logsHtml}
<h3>All tests</h3>${everyTest}`;
}

// ── security ──────────────────────────────────────────────────────────────

export function renderSecurity(security) {
  if (!security) return "";
  if (security.skipped)
    return `<h2>npm audit</h2><p class="meta">Skipped (${esc(security.skipped)}).</p>`;
  const { audit } = security;
  const head = `<h2>npm audit</h2><p class="meta">${esc(security.checkedAt.slice(0, 16).replace("T", " "))} UTC${audit.status === "ok" ? ` · ${audit.dependencies.prod ?? 0} runtime, ${audit.dependencies.dev ?? 0} dev packages` : ""}. Dependabot and CodeQL results are in the repository's Security tab on GitHub.</p>`;
  if (audit.status !== "ok")
    return `${head}<p>Not checked: ${esc(audit.reason)}</p>`;
  if (!audit.findings.length) return `${head}<p>No known vulnerabilities.</p>`;
  return `${head}<div class="scroll"><table><thead><tr><th>Severity</th><th>Package</th><th>Advisory</th><th>Installed</th><th>Vulnerable</th><th>Scope</th><th>Fix</th></tr></thead><tbody>${audit.findings
    .map(
      (f) =>
        `<tr><td>${sevBadge(f.severity)}${f.cvss ? `<small>CVSS ${f.cvss}</small>` : ""}</td><td class="path">${esc(f.package)}${f.direct ? "<small>direct</small>" : ""}</td><td>${esc(f.title)}<small>${link(f.url, f.id)}</small></td><td class="num">${esc(f.installed)}</td><td class="num">${esc(f.vulnerable)}</td><td>${esc(f.scope === "development" ? "dev" : f.scope)}</td><td>${esc(f.fix)}</td></tr>`,
    )
    .join(
      "",
    )}</tbody></table></div>${audit.indirect.length ? `<p class="meta">Also flagged via a dependency: ${audit.indirect.map((i) => `${esc(i.package)}${i.direct ? " (direct)" : ""} via ${esc(i.through.join(", "))}`).join("; ")}.</p>` : ""}`;
}

// ── markdown, for the CI job summary ──────────────────────────────────────

export function renderSummaryMarkdown({ tests, notable: items, security }) {
  const icon = { bad: "❌", warn: "⚠️", info: "ℹ️", ok: "✅" };
  const lines = ["### Test report", ""];
  if (tests) {
    const c = tests.counts;
    lines.push(
      `${c.passed} passed, ${c.failed} failed, ${c.skipped + c.todo} skipped of ${c.total} tests in ${tests.modules.length} files (${fmtMs(tests.duration)}).`,
      "",
    );
  }
  for (const n of items) lines.push(`- ${icon[n.level]} ${n.text}`);
  const rows = [
    ...(security?.audit?.findings ?? []).map((f) => [
      "npm audit",
      f.severity,
      f.package,
      `[${f.id}](${f.url}) ${f.title}`,
      f.scope === "development" ? "dev" : f.scope,
      f.fix,
    ]),
  ];
  if (rows.length) {
    lines.push(
      "",
      "| Source | Severity | Package | Finding | Scope | Fix |",
      "| --- | --- | --- | --- | --- | --- |",
    );
    for (const r of rows)
      lines.push(
        `| ${r.map((x) => String(x ?? "").replace(/[\\|]/g, "\\$&")).join(" | ")} |`,
      );
  }
  return lines.join("\n") + "\n";
}
