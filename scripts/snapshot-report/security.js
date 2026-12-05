// npm audit on the installed dependencies, for the test report. If the audit
// can't run (offline, registry error) the report says why; it never fails the
// test run. Dependabot and CodeQL results are on GitHub, not in the report.

import { execFile } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

const TIMEOUT = 30_000;
export const SEVERITIES = ["critical", "high", "moderate", "low", "info"];
const SEVERITY_ALIAS = { medium: "moderate", none: "info" };
export const normSeverity = (s) => {
  const v = String(s ?? "info").toLowerCase();
  return SEVERITY_ALIAS[v] ?? (SEVERITIES.includes(v) ? v : "info");
};
export const bySeverity = (a, b) =>
  SEVERITIES.indexOf(a.severity) - SEVERITIES.indexOf(b.severity);

/** run a command; resolves { ok, stdout, stderr, missing } and never rejects */
function run(cmd, args, options = {}) {
  return new Promise((resolve) => {
    execFile(
      cmd,
      args,
      { encoding: "utf8", maxBuffer: 1 << 26, timeout: TIMEOUT, ...options },
      (error, stdout, stderr) =>
        resolve({
          ok: !error,
          stdout: stdout ?? "",
          stderr: stderr ?? "",
          missing: error?.code === "ENOENT",
          timedOut: !!error?.killed,
        }),
    );
  });
}

const firstLine = (s) => String(s).trim().split("\n").find(Boolean) ?? "";

// ── npm audit ─────────────────────────────────────────────────────────────

/** npm audit on every installed dependency; each advisory once per package,
 *  marked runtime or dev from the lockfile */
export async function npmAudit(root) {
  const out = await run("npm", ["audit", "--json"], { cwd: root });
  // npm audit exits 1 when it finds vulnerabilities; the JSON is still there
  let report;
  try {
    report = JSON.parse(out.stdout);
  } catch {
    return {
      status: "unavailable",
      reason: out.timedOut
        ? "npm audit timed out"
        : firstLine(out.stderr) || "npm audit gave no report",
    };
  }
  if (report.error)
    return {
      status: "unavailable",
      reason: `${report.error.code ?? "error"}: ${firstLine(report.error.summary ?? "")}`,
    };

  let lock = {};
  try {
    lock =
      JSON.parse(readFileSync(join(root, "package-lock.json"), "utf8"))
        .packages ?? {};
  } catch {
    // no lockfile: every package then counts as a runtime dependency
  }
  const findings = [];
  const indirect = [];
  for (const v of Object.values(report.vulnerabilities ?? {})) {
    const nodes = v.nodes ?? [];
    const versions = [
      ...new Set(nodes.map((n) => lock[n]?.version).filter(Boolean)),
    ];
    // dev only when every copy installed is a dev dependency
    const scope =
      nodes.length && nodes.every((n) => lock[n]?.dev || lock[n]?.devOptional)
        ? "development"
        : "runtime";
    const fix =
      v.fixAvailable === true
        ? "npm audit fix"
        : v.fixAvailable
          ? `${v.fixAvailable.name}@${v.fixAvailable.version}${v.fixAvailable.isSemVerMajor ? " (major)" : ""}`
          : "none yet";
    for (const via of v.via ?? []) {
      if (typeof via === "string") continue;
      findings.push({
        package: v.name,
        installed: versions.join(", ") || "—",
        severity: normSeverity(via.severity),
        title: via.title,
        id: via.url?.split("/").pop() ?? String(via.source),
        url: via.url,
        vulnerable: via.range,
        fix,
        scope,
        direct: v.isDirect,
        cvss: via.cvss?.score || null,
      });
    }
    const through = (v.via ?? []).filter((x) => typeof x === "string");
    if (through.length)
      indirect.push({
        package: v.name,
        severity: normSeverity(v.severity),
        through,
        direct: v.isDirect,
        scope,
      });
  }
  findings.sort(bySeverity);
  return {
    status: "ok",
    findings,
    indirect,
    counts: report.metadata?.vulnerabilities ?? {},
    dependencies: report.metadata?.dependencies ?? {},
  };
}

/** the audit, or why it was skipped */
export async function collectSecurity(root, { skip } = {}) {
  if (skip) return { skipped: skip };
  const audit = existsSync(join(root, "package-lock.json"))
    ? await npmAudit(root)
    : { status: "unavailable", reason: "no package-lock.json" };
  return { checkedAt: new Date().toISOString(), audit };
}
