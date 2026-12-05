# Security policy

## Supported versions

Security fixes go into the latest release of `@uhero/feasim`. Upgrade to it to receive them.

## Reporting a vulnerability

Please report vulnerabilities privately through GitHub: on the repository's **Security** tab, choose **Report a vulnerability** ([direct link](https://github.com/UHERO/feasim/security/advisories/new)). Don't open a public issue.

Include what you found, how to reproduce it, and the version affected. We'll acknowledge the report, keep you informed, and credit you in the advisory unless you'd rather we didn't.

## Scope

The package is a calculation library: it reads no files, environment or network, and has no runtime dependencies. Relevant reports include inputs that get past `validateInputs`, `validateLevers` or `validateParcel` and make the model crash, hang or return wrong results without an error, and anything in the published package or its build and release workflows.

## What the repository checks

- **CodeQL** scans the TypeScript and the GitHub Actions workflows on every PR, on `main` and weekly.
- **Dependency review** blocks a PR that adds a dependency with a known high or critical vulnerability.
- **Dependabot** opens weekly PRs for outdated or vulnerable dev dependencies and actions.
- **npm audit** checks the runtime dependencies (there are none today) on every CI run.
- **The test report** (`reports/test-report.html`, written by `npm test` and uploaded by CI as the `test-reports` artifact) lists every npm audit advisory, runtime and dev, with a summary on each CI run's page. Dependabot and CodeQL results are in the repository's Security tab.
- Workflows run with read-only tokens except where a job needs more, and npm publishing uses trusted publishing (OIDC) with provenance, not a stored token.
