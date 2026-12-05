// Vitest reporter: after each run, write reports/test-report.html, with
//
//   - what is notable in the run: failures, snapshot changes, warnings and
//     vulnerabilities, worst first;
//   - every test file and test, with failures, timings and console output;
//   - npm audit on the installed dependencies (see security.js;
//     REPORT_SECURITY=0 skips it);
//   - every stored snapshot against the values the code produces now. A
//     snapshot that matched is listed as unchanged; one that didn't is compared
//     field by field, from the stored and new values Vitest reports.
//
// In GitHub Actions it also appends a summary to the job's page.
//
// Which report is which:
//   test-report.html (this file, on every npm test): the code now against
//     the snapshots saved in this checkout. "Did my change move any results?"
//   snapshot-changes.html (compare-ref.js, npm run report:changes): this
//     branch's saved snapshots against another branch, main by default.
//     "What does this branch change compared to main?"

import { execFileSync } from "node:child_process";
import { appendFileSync, existsSync, readFileSync } from "node:fs";
import { basename, dirname, join, relative } from "node:path";

import {
  compareSnapshots,
  openInBrowser,
  readSnapFile,
  renderReport,
  writeFile,
} from "./lib.js";
import { collectSecurity } from "./security.js";
import {
  notable,
  renderNotable,
  renderSecurity,
  renderSummary,
  renderSummaryMarkdown,
  renderTests,
} from "./sections.js";

const MISMATCH = /^Snapshot `(.+)` mismatched$/;
/** "branch @ sha", from the CI environment or git; "" if neither */
function gitRef(root) {
  const env = process.env;
  if (env.GITHUB_SHA)
    return `${env.GITHUB_HEAD_REF || env.GITHUB_REF_NAME || ""} @ ${env.GITHUB_SHA.slice(0, 7)}`;
  try {
    const git = (...a) =>
      execFileSync("git", a, {
        cwd: root,
        encoding: "utf8",
        stdio: ["ignore", "pipe", "ignore"],
      }).trim();
    const dirty = git("status", "--porcelain") ? " (uncommitted changes)" : "";
    return `${git("rev-parse", "--abbrev-ref", "HEAD")} @ ${git("rev-parse", "--short", "HEAD")}${dirty}`;
  } catch {
    return "";
  }
}

const plural = (n, one) => `${n} ${n === 1 ? one : `${one}s`}`;
const off = (v) => /^(0|false|no)$/i.test(v ?? "");

/** an error as the page shows it: its stack keeps only the project's own
 *  frames (not Vitest's), with paths relative to the project */
const toError = (e, root = "") => ({
  name: e?.name,
  message: String(e?.message ?? e ?? "Unknown error"),
  stack: e?.stack
    ? String(e.stack)
        .split("\n")
        .filter(
          (l, i) =>
            i === 0 ||
            (/^\s+at /.test(l) &&
              !/node_modules|node:internal|<anonymous>/.test(l)),
        )
        .slice(0, 10)
        .join("\n")
        .replaceAll(`file://${root}/`, "")
        .replaceAll(`${root}/`, "")
    : undefined,
  diff: e?.diff,
  snapshot: MISMATCH.test(e?.message ?? ""),
});

export default class TestReport {
  onInit(vitest) {
    this.vitest = vitest;
    this.root = vitest.config.root;
    // watch mode reruns on every save; a tab, and a trip to npm and GitHub,
    // each time would be too many
    this.watch = !!vitest.config.watch;
    this.open = !this.watch;
  }

  onTestRunStart() {
    this.started = performance.now();
    this.logs = [];
  }

  onUserConsoleLog(log) {
    const task = log.taskId
      ? this.vitest.state.idMap.get(log.taskId)
      : undefined;
    const file = task?.file?.filepath ?? task?.filepath;
    const where =
      [
        file && relative(this.root, file),
        task && task.type !== "suite" ? task.name : null,
      ]
        .filter(Boolean)
        .join(" › ") ||
      log.origin ||
      "";
    this.logs.push({ type: log.type, content: log.content, where });
  }

  async onTestRunEnd(testModules, unhandledErrors = []) {
    const duration = performance.now() - (this.started ?? performance.now());
    const snapshots = [];
    const modules = [];
    let otherFailures = 0;
    for (const module of testModules) {
      const file = relative(this.root, module.moduleId);
      const tests = [];
      // tests that ran, and the snapshots that didn't match
      const ran = new Set();
      const mismatched = new Map();
      for (const test of module.children.allTests()) {
        const result = test.result();
        const diag = test.diagnostic();
        if (result.state === "passed" || result.state === "failed")
          ran.add(test.fullName);
        for (const error of result.errors ?? []) {
          const key = MISMATCH.exec(error.message ?? "")?.[1];
          if (
            key &&
            typeof error.expected === "string" &&
            typeof error.actual === "string"
          )
            mismatched.set(key, error);
          else otherFailures++;
        }
        tests.push({
          name: test.fullName,
          state: result.state,
          mode: test.options?.mode,
          note: result.note,
          duration: diag?.duration,
          slow: !!diag?.slow,
          errors: (result.errors ?? []).map((e) => toError(e, this.root)),
        });
      }
      const count = (s) =>
        tests.filter((t) => t.state === s && t.mode !== "todo").length;
      const collectErrors = module.errors?.() ?? [];
      const entry = {
        file,
        state: module.state(),
        duration: module.diagnostic?.().duration,
        tests,
        counts: {
          passed: count("passed"),
          failed: count("failed"),
          skipped: count("skipped"),
          todo: tests.filter((t) => t.mode === "todo").length,
        },
        error: collectErrors.length
          ? collectErrors.map((e) => toError(e, this.root))
          : undefined,
      };
      modules.push(entry);

      const snapPath = join(
        dirname(module.moduleId),
        "__snapshots__",
        `${basename(module.moduleId)}.snap`,
      );
      if (!existsSync(snapPath)) continue;
      const snapFile = relative(this.root, snapPath);
      const stored = Object.entries(
        readSnapFile(readFileSync(snapPath, "utf8")),
      );
      entry.snapshots = stored.length;
      for (const [key, value] of stored) {
        const error = mismatched.get(key);
        // a snapshot key is its test's full name and a counter
        const testName = key.replace(/ \d+$/, "");
        if (error)
          snapshots.push({
            file: snapFile,
            key,
            status: "changed",
            before: error.expected,
            after: error.actual,
            ...compareSnapshots(error.expected, error.actual),
          });
        else
          snapshots.push({
            file: snapFile,
            key,
            status: ran.has(testName) ? "match" : "not run",
            before: value,
            after: value,
          });
      }
    }
    if (!modules.length) return;

    const sum = (k) => modules.reduce((n, m) => n + m.counts[k], 0);
    const tests = {
      modules,
      duration,
      counts: {
        total: modules.reduce((n, m) => n + m.tests.length, 0),
        passed: sum("passed"),
        failed: sum("failed"),
        skipped: sum("skipped"),
        todo: sum("todo"),
      },
      unhandled: unhandledErrors.map((e) => toError(e, this.root)),
      logs: this.logs ?? [],
      slowThreshold: this.vitest.config.slowTestThreshold,
      env: `Node ${process.versions.node}, ${process.platform}`,
    };

    const skip = off(process.env.REPORT_SECURITY)
      ? "REPORT_SECURITY is off"
      : this.watch
        ? "watch mode (run `npm test` for them)"
        : undefined;
    const security = await collectSecurity(this.root, { skip });

    const changed = snapshots.filter((s) => s.status === "changed").length;
    const items = notable({ tests, snapshots, security });
    const notes = [];
    if (otherFailures)
      notes.push(
        `${otherFailures} test failure(s) other than snapshot mismatches; see Tests above.`,
      );
    if (changed)
      notes.push(
        "A test stops at its first mismatched snapshot, so a later snapshot in the same test is listed as unchanged until the first is fixed.",
      );
    const out = join(this.root, "reports", "test-report.html");
    writeFile(
      out,
      renderReport({
        title: "feasim test report",
        subtitle: [
          gitRef(this.root),
          tests.env,
          `${new Date().toISOString().slice(0, 16).replace("T", " ")} UTC`,
        ]
          .filter(Boolean)
          .join(" · "),
        snapshots,
        notes,
        header: renderSummary({ tests, snapshots, security }),
        prelude:
          renderNotable(items) + renderTests(tests) + renderSecurity(security),
      }),
    );
    if (process.env.GITHUB_STEP_SUMMARY)
      appendFileSync(
        process.env.GITHUB_STEP_SUMMARY,
        renderSummaryMarkdown({ tests, notable: items, security }) + "\n",
      );

    const snapSummary = !snapshots.length
      ? `${tests.counts.passed} of ${tests.counts.total} tests passed`
      : changed
        ? `${changed} of ${snapshots.length} snapshots differ from the stored values`
        : `all ${snapshots.filter((s) => s.status === "match").length} snapshots match`;
    const flagged = items.filter(
      (n) => n.level === "bad" || n.level === "warn",
    ).length;
    console.log(
      `\n Test report: ${snapSummary}${flagged ? `, ${plural(flagged, "issue")}` : ""} → ${relative(process.cwd(), out)}`,
    );
    if (this.open) openInBrowser(out);
  }
}
