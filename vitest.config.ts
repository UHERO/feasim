import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // the usual terminal output, then reports/test-report.html: every test,
    // npm audit, and every stored snapshot against the values the code
    // produces now
    reporters: ["default", "./scripts/snapshot-report/reporter.mjs"],
    // npm run test:coverage; the HTML report is coverage/index.html
    coverage: {
      provider: "v8",
      include: ["src/**/*.ts"],
      reporter: ["text-summary", "html", "json-summary"],
      // a little under today's numbers (97 / 94 / 97 / 98): a change that
      // drops coverage fails, small shifts don't
      thresholds: { statements: 95, branches: 90, functions: 95, lines: 95 },
    },
  },
});
