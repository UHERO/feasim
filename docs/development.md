# Developer guide

How to set up, change, test and release the model.

## Setup

Clone the repository, then:

```sh
npm install            # install dev dependencies (Node 22 or later)
npm test               # run the tests
npx vitest run -u      # re-record the pinned results after a deliberate change
npm run build          # build dist

npm run check          # what CI checks: typecheck, lint, format, tests
npm run format         # format with Prettier (code and config; Markdown is left as written)
npm run lint           # ESLint; npx eslint . --fix fixes most problems
npm run test:coverage  # coverage, failing under the minimums in vitest.config.ts
npm run check:package  # build, then check the package resolves for ESM, CommonJS and TypeScript
```

## Where to make a change

| Change | Here |
| --- | --- |
| A rate, fee, cost or other constant | `src/calculations/shared/constants.ts`. Zoning, parking, unit-mix, water-charge and HHFDC-price values have their own files there (`zoning.ts`, `parking.ts`, `units.ts`, `water-charges.ts`, `hhfdc-prices.ts`) |
| The order of the steps every pathway runs | `src/calculations/calc-pathway.ts` (`runPathway`) |
| A rule only one pathway has | That pathway's `src/calculations/calc-*.ts`, which passes it to `runPathway` |
| A calculation every pathway shares | `src/calculations/shared/`: `pipeline.ts` (income, IRR, costs, loans), `strategies.ts` (hold and flip), `massing.ts` (floor plates, podium), `zoning.ts` (FAR, coverage, retail), `parking.ts`, `units.ts` (unit mix, rents), `tod.ts` |
| How a real parcel's height or FAR is set | `src/parcels.ts` (`pathwayEnvelope`) |
| A default assumption | `src/defaults.ts`: `FEASIM_DEFAULTS` if every pathway shares it, otherwise the pathway's own (`BILL7_DEFAULTS`, ...). The calculators and the dashboard read it from there |
| The feasibility verdict | `VERDICT_THRESHOLDS` and `OVERALL_RULE` in `src/feasibility.ts` |
| A new model input, or a change to one | `SliderInputs` in `src/calculations/shared/types.ts` and its spec in `INPUT_FIELDS` (`src/validation.ts`), with the `pathways` that read it and its `role`; the typecheck fails until both agree, and `test/metadata.test.ts` fails until `pathways` matches the pathways the model actually reads it in. A parcel field: `Parcel` in `parcels.ts` and `PARCEL_FIELDS` |
| A new result field, or a change to one | `ParcelOutput` in `shared/types.ts` and its spec in `OUTPUT_FIELDS` (`src/outputs.ts`); the typecheck fails until both agree |
| What the calculator (Project View) assumes about its lot | `src/calculator.ts` (`CALCULATOR_TOD`, `calculatorInputs`); `test/calculator.test.ts` checks it reproduces every case in the calculator fixture |
| A pathway's name or summary | `PATHWAYS` in `src/pathways.ts` |
| A lever's slider range | `range` in its spec in `INPUT_FIELDS` (`src/validation.ts`), or a pathway's own limit in `leverRange` (`src/validation.ts`); `test/metadata.test.ts` fails if a range leaves the field's bounds or leaves out a pathway's default |
| A pathway's parking rule, affordable AMI ceiling or lot size limits | `PATHWAY_POLICY` in `src/pathways.ts`; `test/metadata.test.ts` checks the parking rule against the model |
| The values an input allows | The list it comes from: `PROGRAM_IDS` and the other choice lists in `shared/types.ts`, `UNIT_MIX` for unit types, `INCOME_LIMITS` for AMI levels, the district lists for zones. The types, validators and JSON Schemas follow |

Remember the historical ids: `bill6` is the Standard (post Ord. 26-7) pathway and `standard` is the pre-Ord. 26-7 pathway.

UHERO's Housing Policy Simulator runs on this package, so a model change is made here and reaches the simulator when a new version is published.

## Test report

Every `npm test` also writes `reports/test-report.html`. It opens in your browser when the run ends (not in CI or watch mode; set `REPORT_OPEN=0` to stop it). It has:

- **Summary and issues**: a table of the results (tests, snapshots, npm audit) with the branch and commit, then each problem, worst first: failed tests, changed snapshots, skipped and slow tests, anything the tests wrote to stderr, vulnerabilities, and security checks that couldn't run.
- **Tests**: each test file's passed, failed and skipped counts and time; every failure with its message, the project's lines of the stack and the expected/received diff; the slowest tests; the tests' console output; and every test with its result and time.
- **npm audit**: every advisory in the installed dependencies, marked runtime or dev, with severity and fix. It needs the network and adds a few seconds; `REPORT_SECURITY=0 npm test` skips it, and watch mode always does. If it can't run, the report says why and the tests still pass. Dependabot and CodeQL results are in the repository's Security tab on GitHub.
- **Snapshots**: each stored snapshot against the values the code produces now. When a snapshot doesn't match, the page lists every field that changed, with the stored value, the new one, the change and the percentage, and a table of changes by field across all snapshots. Look at what a change moved before running `npx vitest run -u` to accept it.

To see what a branch changes against another, after the snapshots are updated:

```sh
npm run report:changes                 # against origin/main
npm run report:changes -- v0.5.0       # against any git ref
```

This writes `reports/snapshot-changes.html` and opens it. CI runs it on every pull request against the base branch. On the Node 24 run, CI puts a summary of the test report, including every vulnerability found, and of the snapshot changes on the run's page, and uploads both reports as the `test-reports` artifact. `reports/` is not committed.

The two reports compare different things: `test-report.html` compares the code now with the snapshots saved in your checkout (did my change move any results?), and `snapshot-changes.html` compares this branch's saved snapshots with another branch's (what does this branch change?).

The code is in `scripts/snapshot-report/`:

| File | What it does |
| --- | --- |
| `reporter.js` | The Vitest reporter that writes `test-report.html` (set in `vitest.config.ts`) |
| `compare-ref.js` | `npm run report:changes`: writes `snapshot-changes.html` |
| `lib.js` | Shared by both: reads snapshot files, compares them field by field, renders the page |
| `sections.js` | The test report's summary, issues, tests and npm audit sections |
| `security.js` | Runs `npm audit` for the test report |

## Security checks

CodeQL, dependency review, Dependabot and `npm audit` run in CI; see [SECURITY.md](../SECURITY.md) for what each covers and how to report a vulnerability. npm audit's results are also in the test report.

## Keeping the Project View and Citywide View in agreement

Both views run the same calculations; the Citywide View only supplies each parcel's envelope. In this package `calcSingle` is the Project View and `calcParcel` is the Citywide View. After a change, the same inputs must give the same result in both: check a few cases by putting a parcel's envelope (height, FAR and, for TOD, the tier) into `calcSingle` and comparing the outputs with `calcParcel`. TOD keeps a stricter check: the Project View builds its TOD envelope with the Citywide View's own `todEnvelope`.

## Tests

The tests are in `test/`:

- **`model.test.ts`** pins every output of the model for each pathway: its defaults, scenarios that exercise its branches (grants, the Bill 7 tax exemption, park dedication, retail, impact fees, financing, the envelope), and a sample of Oahu parcels (every zone, with the smallest, median and largest lot and the tallest height). It also checks rules that must hold whatever the numbers. For example, the same inputs give the same outputs, inputs are never modified, unit counts are whole and consistent, and policy rules such as Bill 7's 60 ft cap, its park waiver and the TOD permit tiers.
- **`calculator.test.ts`** runs single hypothetical lots through `calcSingle` (`test/data/calculator-defaults.json`): each pathway's defaults, with retail on and off and under each TOD regime and tier. It checks the Article 6 parking minimum, and that the FAR and height match what `pathwayEnvelope` gives the same lot.
- **`gauge.test.ts`** runs 287 Oahu parcels through `calcParcel` (`test/data/gauge-parcels.json`), including TOD parcels in every regime, station area and industrial district, PD-T parcels with bonus heights, and parcels with and without the parking exemption. It pins the per-parcel results and totals, and checks the rules on every parcel: exempt parcels build no stalls and the rest the legal minimum, bicycle parking outside industrial zones, no loading on lots of 7,500 sqft or less, the PD-T 40 ft front strip, the IMX-1 unit cap, and the TOD status of industrial land.

Any change that moves a result fails the snapshot tests, on purpose. If the change is intended, run `npx vitest run -u`, review the snapshot diff in git, and commit it with the change.

## Commits and releases

Releases are automated with [release-please](https://github.com/googleapis/release-please). It reads the commit messages on `main` and opens a release PR that bumps the version in `package.json` and updates `CHANGELOG.md`. Merging that PR creates the GitHub Release and publishes the package to npm. Don't bump the version by hand.

For this to work, write commit messages in the [Conventional Commits](https://www.conventionalcommits.org/) format: `type: short description`.

| Prefix | Use for | Release |
| --- | --- | --- |
| `fix:` | a bug fix | patch (0.2.0 → 0.2.1) |
| `feat:` | a new feature | minor (0.2.0 → 0.3.0) |
| `feat!:`, `fix!:`, or a `BREAKING CHANGE:` footer | a change that breaks existing users | major (0.2.0 → 1.0.0) |
| `docs:`, `chore:`, `ci:`, `test:`, `refactor:` | everything else | no release on their own |

Examples: `feat: add pre-construction premiums`, `fix: correct the Bill 7 height cap`.

- The bump is the highest level among the commits since the last release. Messages with no prefix are ignored, so they never trigger a release.
- If a PR is squash-merged, the PR title becomes the commit message on `main`, so give the PR title the prefix.
- Before version 1.0.0, release-please bumps more conservatively: a breaking change gives a minor bump and a `feat:` gives a patch bump.
- To force a specific version, add `Release-As: 1.0.0` as a footer in a commit message.

## Checks before a commit

- `npm run check` passes, and any snapshot changes are intended.
- The Project View and Citywide View agree on the cases you changed.
- For model changes, sanity checks still hold: more parking never gives more units, a building never exceeds its height or FAR, and the required stalls always fit.
