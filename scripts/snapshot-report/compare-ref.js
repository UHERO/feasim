// Compare the snapshots in the working tree with those at a git ref, field by
// field: what a branch changes in the model's results. Writes
// reports/snapshot-changes.html.
//
//   node scripts/snapshot-report/compare-ref.js [ref] [--summary <file>]
//
// ref defaults to origin/main. --summary appends a markdown summary to <file>
// (in CI, $GITHUB_STEP_SUMMARY).
//
// Not the same as test-report.html (reporter.js, on every npm test), which
// compares the code now against the snapshots saved in this checkout. This
// compares saved snapshots between branches, so run it after updating them
// (npx vitest run -u).

import { execFileSync } from "node:child_process";
import { appendFileSync, existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import {
  compareSnapshots,
  openInBrowser,
  readSnapFile,
  renderMarkdown,
  renderReport,
  writeFile,
} from "./lib.js";

const args = process.argv.slice(2);
const summaryAt = args.indexOf("--summary");
const summaryFile = summaryAt >= 0 ? args[summaryAt + 1] : undefined;
// the first argument that is neither a flag nor the --summary file
const ref =
  args.find(
    (a, i) => !a.startsWith("--") && (summaryAt < 0 || i !== summaryAt + 1),
  ) ?? "origin/main";
const SNAP_DIR = "test/__snapshots__";

const git = (...a) =>
  execFileSync("git", a, { encoding: "utf8", maxBuffer: 1 << 28 });
try {
  git("rev-parse", "--verify", "--quiet", `${ref}^{commit}`);
} catch {
  console.error(
    `Unknown git ref "${ref}". Fetch it first (git fetch origin) or pass another.`,
  );
  process.exit(2);
}

const atRef = new Set(
  git("ls-tree", "--name-only", ref, `${SNAP_DIR}/`)
    .split("\n")
    .filter((f) => f.endsWith(".snap")),
);
const here = new Set(
  existsSync(SNAP_DIR)
    ? readdirSync(SNAP_DIR)
        .filter((f) => f.endsWith(".snap"))
        .map((f) => `${SNAP_DIR}/${f}`)
    : [],
);

const snapshots = [];
for (const file of [...new Set([...atRef, ...here])].sort()) {
  const before = atRef.has(file)
    ? readSnapFile(git("show", `${ref}:${file}`))
    : {};
  const after = here.has(file) ? readSnapFile(readFileSync(file, "utf8")) : {};
  for (const key of new Set([...Object.keys(before), ...Object.keys(after)])) {
    const texts = { before: before[key], after: after[key] };
    if (!(key in before))
      snapshots.push({ file, key, status: "added", ...texts });
    else if (!(key in after))
      snapshots.push({ file, key, status: "removed", ...texts });
    else if (before[key] === after[key])
      snapshots.push({ file, key, status: "match", ...texts });
    else
      snapshots.push({
        file,
        key,
        status: "changed",
        ...texts,
        ...compareSnapshots(before[key], after[key]),
      });
  }
}

const head = git("rev-parse", "--short", "HEAD").trim();
const title = `Snapshot changes against ${ref}`;
const out = join("reports", "snapshot-changes.html");
writeFile(
  out,
  renderReport({
    title,
    subtitle: `The stored snapshots in the working tree (at ${head}, plus any uncommitted changes) against ${ref}.`,
    snapshots,
  }),
);
if (summaryFile)
  appendFileSync(summaryFile, renderMarkdown({ title, snapshots }) + "\n");
const changed = snapshots.filter((s) => s.status === "changed").length;
console.log(
  `${changed} of ${snapshots.length} snapshots changed against ${ref} → ${out}`,
);
openInBrowser(out);
