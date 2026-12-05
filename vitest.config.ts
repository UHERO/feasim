import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // the usual terminal output, then reports/test-report.html: every test,
    // the security checks, and every stored snapshot against the values the
    // code produces now
    reporters: ["default", "./scripts/snapshot-report/reporter.mjs"],
  },
});
