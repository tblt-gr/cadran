# Contributing to Cadran Budget

By participating, you agree to follow the [Code of Conduct](./CODE_OF_CONDUCT.md). Never report a
vulnerability through a public issue or pull request; follow the [Security Policy](./SECURITY.md).

## Before you start

Cadran Budget is preparing its 1.0.0 MVP. Read the [README](./README.md) before proposing a change.
Open an issue before significant work to confirm scope and domain invariants.

Use the Linux/WSL2 Docker installation in the README for the full stack. Host-only frontend
checks require Node.js 22.22 or newer and the pnpm version pinned in `package.json`. Backend
commands require PHP 8.5 in the tooling container; do not run them with host PHP.

```bash
git clone git@github.com:tblt-gr/cadran.git
cd cadran
pnpm install
pnpm quality
```

The installation enables the local Git hooks. Enable them again manually with:

```bash
./scripts/install-git-hooks.sh
```

## Issues

Use the forms under `.github/ISSUE_TEMPLATE`. Write issues, pull requests, branch names, commit
messages, titles, and descriptions in English.

A functional ticket states:

1. the user problem, scope, and non-goals;
2. observable acceptance criteria, errors, and empty states;
3. domain invariants, signs, precision, and rounding rules;
4. relevant threats and OWASP ASVS 5.0 controls;
5. expected domain, integration, and interface tests;
6. workspace authorization and logging constraints;
7. migration, OpenAPI, public documentation, or decision-summary needs.

Do not list files to change. Describe expected behavior and testable acceptance criteria instead.

## Branches and commits

- Branch from `main`.
- Use `feat/short-description`, `fix/short-description`, `docs/short-description`, or
  `chore/short-description`.
- Use one issue, one branch and one pull request for a coherent capability. Keep branches short.
- Never push directly to `main`.

Commit messages follow [Conventional Commits](https://www.conventionalcommits.org/):

```text
feat: add account creation flow
fix: preserve decimal precision during import
docs: clarify transfer invariants
test: cover split transaction rounding
ci: add composer audit
chore: update development dependencies
```

The `commit-msg` hook enforces this locally, and CI validates every pull request again.

## Pull requests

- Target `main` and link one primary issue with `Closes #123`.
- Copy the primary issue's milestone and labels onto the pull request when creating it. A pull
  request without an issue still gets the open milestone, a type label (`enhancement`, `bug`,
  `documentation`, ...) and the matching `area:*` labels.
- Use a Conventional Commit title.
- Write the title, description, review comments, and testing instructions in English.
- Complete the pull request template and provide reproducible verification steps.
- Add one sentence to the `Unreleased` section of `CHANGELOG.md` under `Added`, `Changed`,
  `Fixed` or `Security`, in the same pull request, whenever the change is visible to a user or an
  operator. Skip it for tests, CI, tooling and internal refactors. Release preparation dates that
  section; do not edit it any other way.
- Include sanitized desktop and mobile screenshots for visual changes.
- Do not include unrelated changes.
- Use squash merges only and delete the branch after merging.

## Quality checks

`make quality` and `make test` are the global entry points. `make quality` runs
PHP-CS-Fixer, PHPStan, PHPUnit, module-boundary checks, ESLint, strict TypeScript, the OpenAPI
lint, documented-command checks and infrastructure checks; `make test` runs PHPUnit against PostgreSQL and the frontend suite.
To iterate on one backend test, run `make test-api FILTER=ExactDecimalTest`. `FILTER` is a PHPUnit
`--filter` expression (class, method or `Class::method`; quote it when it contains spaces) passed as a
single argument. `make shell` opens an interactive shell in the tooling container as the host user,
on the database network with the repository mounted.
Do not add a required quality tool without wiring it into the matching global command and into CI.

Browser end-to-end checks cover the critical journeys and are a pull-request gate for applicable
application changes: CI runs them for frontend, API, client, tooling and runtime changes, and
documentation-only changes can skip the browser job according to its path filter. The aggregate gate
accepts that intentional skip. Browser checks run on their own disposable stack (compose project
`cadran_e2e`, own containers, volumes and secrets, HTTPS on port 8444), never on the personal
installation.
Provision its throwaway owner and demo data first:

```bash
make e2e-provision
make e2e
```

Each test removes the rows it created. `make e2e-reset` drops the containers and volumes of the
`cadran_e2e` project only; run `make e2e-provision` again afterwards.

The runner uses the Linux host network. `E2E_PORT` (default 8444) sets the published HTTPS port;
`E2E_OWNER_EMAIL` and `E2E_OWNER_PASSWORD` must match that disposable owner. These command
arguments are test credentials, never production credentials. Failures leave sanitized-by-review
traces and screenshots in `var/e2e-results/`; inspect them for sensitive content before sharing.

Documentation and contract checks also run without Docker:

```bash
pnpm format        # format supported files
pnpm format:check  # verify formatting without modifying files
pnpm lint:docs     # validate published Markdown files
pnpm quality       # formatting, linting, OpenAPI bundle check and lint, and type checks
pnpm audit         # audit locked npm dependencies
```

Every pull request runs the same gates in CI: the checks above, backend tests on a
throwaway PostgreSQL, migrations from an empty database and from the released schema, an
OpenAPI bundle, duplicate-component and client-generation check, a production build of both applications, Composer
and npm audits, and a Trivy scan of the runtime images. The aggregate `CI gate` status is the
one branch protection requires.

The backend performance budgets (`make perf`) do not run on pull requests: the `Performance (weekly)`
workflow runs them every Monday on `main` and opens an issue when a budget fails.
Mutation testing of the financial invariants (`make mutation`) is likewise weekly only: the
`Mutation testing (weekly)` workflow fails and opens an issue when the score drops below the
thresholds of `apps/api/infection.json5`, and attaches the HTML report for seven days.

Migrations live in `apps/api/migrations`. A migration whose `up()` issues `INSERT`, `UPDATE` or
`DELETE` statements (including `WITH ... UPDATE` and `WITH ... INSERT`) rewrites rows and must
return a `getDescription()` starting with `[data]` followed by a space, so an operator can spot it before an
upgrade. A schema-only migration never carries that prefix. `MigrationConventionTest` enforces
both rules and names the offending file.

## Size thresholds

A PHP class over 300 lines or a React component over 250 lines triggers a responsibility review.
`make architecture` (so `make quality` and CI) enforces it with `wc -l` on every PHP file under
`apps/api/src` and every `.tsx` file under `apps/web/src`, except `*.spec.tsx` and `*.test.tsx`.

A file above its threshold fails unless `scripts/file-size-allowlist.txt` lists it. One entry per
line, sorted by path, `#` comments allowed:

```text
<ceiling> <path> <reason>
```

The ceiling is the current line count: the file may stay above the threshold but cannot grow. The
gate also fails when a listed file is back under the threshold or no longer exists, so the list
only shrinks. Use the reason `split pending` only when no honest justification exists, and track
the split in an issue.

## Dependency updates

Dependabot stays alerts-only (`open-pull-requests-limit: 0`): updates follow a monthly routine
instead of a stream of automated pull requests.

On the first working day of each month:

1. Run `make outdated` to list the outdated npm and Composer direct dependencies.
2. Update every minor and patch release in one `chore(deps)` pull request. Major versions are
   left out and each gets its own issue.
3. Run `make quality test build audit e2e` and check that no rendered value, API response or
   reference test changed.
4. Keep `pnpm.overrides` minimal: remove an override once its parent resolves a fixed version
   on its own.

Security advisories are handled as soon as Dependabot raises them, outside the monthly cycle.

## Implementation principles

- Protect invariants in the domain and PostgreSQL, not only in the interface.
- Use exact decimals from storage to display; never use binary floating point for finance.
- Keep controllers thin and financial logic out of React.
- Prefer explicit, local solutions over premature abstractions.
- Record durable decisions that affect several modules before implementation.
- Document every formula with a numerical example and reference tests.
- Handle loading, empty, error, and non-calculable states.
- Draw a loading skeleton of the whole final page: static chrome (titles, labels, table headers,
  buttons, links) stays real and only query-driven values are placeholder blocks.
- Write each skeleton as a mirror of the loaded component's HTML, element for element: same tags,
  nesting, classes, table caption and mobile `data-label`s. Only leaves holding a query value become
  `SkeletonBlock`s, placed in the value's own tag. Prefer rendering the real component frozen
  (`fieldset disabled inert`) when its values are already known, or letting the loaded component
  render its own blocks for absent data; a separate `XxxSkeleton.tsx` stays next to its component,
  reuses its static sub-components and changes in the same commit. Never replace a panel, cell or
  modal with a bare "Loading…" text.
- Meet WCAG 2.2 AA with semantic HTML, keyboard access, focus management, contrast, and chart
  alternatives.

## API compatibility

`/api/v1` ships with the web application of the same release and has no other supported client. A
change may break `/api/v1` only together with the matching web change in the same pull request.
Once a third-party client is supported, a breaking change requires `/api/v2`.

The contract is edited under `apps/api/openapi/src` (one file per path in `paths/` and per
component in `components/`, referenced by `$ref` from `src/openapi.yaml`). Run `pnpm openapi:bundle`
to regenerate `apps/api/openapi/openapi.yaml`, which stays committed because the PHP tests, the
client generator and the CSRF check read it. Never edit the bundle by hand: `pnpm quality` and CI
fail when it differs from a fresh bundle of the sources. A new component is also listed in
`src/openapi.yaml` so the bundle keeps a stable order, and `pnpm openapi:duplicates` fails when two
component files are identical.

The TypeScript client under `packages/api-client/src/generated` is generated from the bundle,
ignored by git and never committed. `make install`, `make generate`, `pnpm generate:api`,
`pnpm test`, `pnpm build` and `pnpm quality` rebuild it. Regenerate it after a checkout that changes
the bundle.

## Hooks and branch protection

`pnpm install` configures `core.hooksPath=.githooks` in the current clone and installs Lefthook:

- `pre-commit` runs Prettier and markdownlint on staged files;
- `commit-msg` runs commitlint;
- `pre-push` blocks direct pushes to `main` on the official repository.

Hooks are only a local safety net and can be bypassed. Configure GitHub branch protection for
`main` as well. The intended protection is versioned in `.github/rulesets/main.json`: it requires
pull requests, a green `CI gate`, an up-to-date branch, resolved conversations, squash merges and
linear history, with no permanent bypass. The aggregate gate includes the applicable browser job.

## Releases

Create releases only from a commit already merged into `main` with a successful `CI gate`.
A tag is placed only on a `main` commit whose `CI gate` push run succeeded, which `release.yml`
enforces.
Follow the [release checklist](./.github/RELEASE_CHECKLIST.md), including a recorded clean-machine
installation and operational recovery rehearsal. Keep the upcoming 1.0.0 capabilities under
`Unreleased` until the release is actually prepared. Update the root package version as part of
that preparation, not merely to document the upcoming release.

Project policy requires a signed annotated `vMAJOR.MINOR.PATCH` tag. The release workflow
rejects lightweight tags, tags whose signature GitHub does not verify (the signing key must be
registered on the tagger's account) and tags on another commit, and checks that the tag matches the
root package version and an eligible commit.

Published tags are immutable: the `release-tags` ruleset, versioned in
`.github/rulesets/release-tags.json`, refuses to move or delete any `v*` tag. The repository owner
applies it once and checks it with:

```bash
gh api repos/tblt-gr/cadran/rulesets --method POST --input .github/rulesets/release-tags.json
gh api repos/tblt-gr/cadran/rulesets
```

For example, after the 1.0.0 release preparation is merged and verified:

```bash
git switch main
git pull --ff-only
git tag -s v1.0.0 -m "cadran v1.0.0"
git push origin v1.0.0
```

`scripts/release.sh` (`RELEASE_MILESTONE=vX.Y.Z pnpm release X.Y.Z`) bumps the root package version, dates the `Unreleased`
section, opens and merges the release pull request, waits for the `CI gate` and pushes the signed
tag. `RELEASE_MILESTONE` is required: it names the milestone of the release pull
request. Each pull request already adds its own line to `Unreleased` (see Pull requests). Do not claim
unfinished or unverified work has shipped.
