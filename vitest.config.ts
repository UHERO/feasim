import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // the usual terminal output, then reports/test-report.html: every test,
    // npm audit, and every stored snapshot against the values the code
    // produces now
    reporters: ["default", "./scripts/snapshot-report/reporter.js"],
    // npm run test:coverage: the totals in the terminal, and a failure if
    // they drop under the thresholds
    coverage: {
      provider: "v8",
      include: ["src/**/*.ts"],
      reporter: ["text-summary"],
      // a little under today's numbers (97 / 94 / 97 / 98): a change that
      // drops coverage fails, small shifts don't
      thresholds: { statements: 95, branches: 90, functions: 95, lines: 95 },
    },
  },
});
