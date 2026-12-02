// Vitest reporter: after each run, write reports/snapshot-report.html, which
// compares every stored snapshot with the values the code produces now. A
// snapshot that matched is listed as unchanged; one that didn't is compared
// field by field, from the stored and new values Vitest reports.

import { existsSync, readFileSync } from "node:fs";
import { basename, dirname, join, relative } from "node:path";

import { compareSnapshots, openInBrowser, readSnapFile, renderReport, writeFile } from "./lib.mjs";

const MISMATCH = /^Snapshot `(.+)` mismatched$/;

export default class SnapshotReport {
  onInit(vitest) {
    this.root = vitest.config.root;
    // watch mode reruns on every save; a tab each time would be too many
    this.open = !vitest.config.watch;
  }

  onTestRunEnd(testModules) {
    const snapshots = [];
    let otherFailures = 0;
    for (const module of testModules) {
      const snapPath = join(dirname(module.moduleId), "__snapshots__", `${basename(module.moduleId)}.snap`);
      if (!existsSync(snapPath)) continue;
      const file = relative(this.root, snapPath);
      // tests that ran, and the snapshots that didn't match
      const ran = new Set();
      const mismatched = new Map();
      for (const test of module.children.allTests()) {
        const result = test.result();
        if (result.state === "passed" || result.state === "failed") ran.add(test.fullName);
        for (const error of result.errors ?? []) {
          const key = MISMATCH.exec(error.message ?? "")?.[1];
          if (key && typeof error.expected === "string" && typeof error.actual === "string")
            mismatched.set(key, error);
          else otherFailures++;
        }
      }
      for (const [key, stored] of Object.entries(readSnapFile(readFileSync(snapPath, "utf8")))) {
        const error = mismatched.get(key);
        // a snapshot key is its test's full name and a counter
        const testName = key.replace(/ \d+$/, "");
        if (error)
          snapshots.push({ file, key, status: "changed", before: error.expected, after: error.actual, ...compareSnapshots(error.expected, error.actual) });
        else snapshots.push({ file, key, status: ran.has(testName) ? "match" : "not run", before: stored, after: stored });
      }
    }
    if (!snapshots.length) return;

    const changed = snapshots.filter((s) => s.status === "changed").length;
    const notes = [];
    if (otherFailures) notes.push(`${otherFailures} test failure(s) other than snapshot mismatches; see the test output.`);
    if (changed) notes.push("A test stops at its first mismatched snapshot, so a later snapshot in the same test is listed as unchanged until the first is fixed.");
    const out = join(this.root, "reports", "snapshot-report.html");
    writeFile(
      out,
      renderReport({
        title: "Snapshot report",
        subtitle: `The values the code produces now, against the stored snapshots. ${new Date().toISOString().slice(0, 16).replace("T", " ")} UTC.`,
        snapshots,
        notes,
      })
    );
    const summary = changed
      ? `${changed} of ${snapshots.length} snapshots differ from the stored values`
      : `all ${snapshots.filter((s) => s.status === "match").length} snapshots match`;
    console.log(`\n Snapshot report: ${summary} → ${relative(process.cwd(), out)}`);
    if (this.open) openInBrowser(out);
  }
}

