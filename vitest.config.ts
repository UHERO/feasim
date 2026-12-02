import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // the usual terminal output, then reports/snapshot-report.html: every
    // stored snapshot against the values the code produces now
    reporters: ["default", "./scripts/snapshot-report/reporter.mjs"],
  },
});
