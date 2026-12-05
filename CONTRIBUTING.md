# Contributing

Thanks for helping with `@uhero/feasim`. The [developer guide](docs/development.md) covers where each kind of change goes, how the tests work and how releases happen; this page is the short version.

## Set up

Use Node.js 22 or later, then:

```sh
npm install
npm test
```

## Make a change

1. Branch from `main`.
2. Make the change. Model changes go in `src/`; see "Where to make a change" in the developer guide.
3. Run everything CI runs:

   ```sh
   npm run check            # typecheck, lint, format check, tests
   npm run test:coverage    # coverage, with the minimums in vitest.config.ts
   npm run check:package    # the built package resolves for ESM, CommonJS and TypeScript
   ```

   `npm run format` and `npx eslint . --fix` fix most style problems.

4. If a model result changed on purpose, update the snapshots with `npx vitest run -u` and review the diff (`reports/test-report.html` shows every changed field).
5. Open a pull request. Give it a [Conventional Commits](https://www.conventionalcommits.org/) title (`fix: ...`, `feat: ...`): it becomes the commit on `main` and the release note.

## Run the tests

Use `npm test` or `bun run test`. Don't use `bun test`: that is Bun's own test runner, which skips the report and writes duplicate snapshots.

## Report a bug or a vulnerability

Open an issue for a bug or a result that looks wrong. Report security problems privately, as [SECURITY.md](SECURITY.md) describes.
