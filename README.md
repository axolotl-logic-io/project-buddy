# Drudgery's Downfall

Drudgery's Downfall is a web app that turns doing tasks and brainstorming into an adventure. Production runs at <https://drudgery.fun>.

[Glossary](docs/GLOSSARY.md)

## Local development

Install mise and Docker with Compose, then start Docker. From the repository root, run:

```sh
mise trust
mise install
mise run setup
mise run dev
```

Run `mise run sign-in-link` in a second terminal in the same checkout and open the printed link to sign in. The developer account comes with an example garden grimoire that has one-off and recurring tasks, ideas, notes, tallies, and dates. Running the command again keeps your edits. The development server and the sign-in link use a port derived from the checkout. To choose a port yourself, set `PORT` in both terminals.

Each branch has a development database of its own, made and migrated when you run `mise run dev`. `mise tasks` lists every task, and `mise run db:prune` drops the databases of deleted branches.

## Storybook

Run `mise run //apps/web:storybook` to browse the Shared UI and Features catalogs. Use the Theme toolbar and viewport controls to review components across themes and screen sizes. Add `*.stories.tsx` files under `apps/web/stories/shared-ui/` or the matching feature directory under `apps/web/stories/features/`.

Run `mise run //apps/web:storybook:build` to build the static catalog. The UI integration job runs Storybook render, interaction, and accessibility checks in Chromium, WebKit, and Firefox. To run the Storybook project locally, use this command.

```sh
mise run //apps/web:test:ui-integration -- --project 'ui-integration-storybook*'
```

The full UI integration task also runs the browser scenarios in `apps/web/stories/browser/`, including touch and time zone cases.

## Tests

```sh
mise run lint
mise run test
```

`mise run lint` checks workflows with actionlint and zizmor, shell scripts with
ShellCheck, and repository and app code with Biome, ESLint, and TypeScript. It
also checks whether the site's tables need a migration. To generate one, run
`mise run //apps/web:db:generate` and include its output in the PR. Drizzle Kit
0.x uses the latest schema snapshot in `apps/web/drizzle/meta/` to generate the
next migration. The migrator uses the SQL files and `_journal.json`. Restore
pruned snapshots from Git if Drizzle's upgrade tooling asks for them.

GitHub also reviews dependency changes against the PR base.

The **Dependency audit** workflow checks the npm lockfile daily and on lockfile
changes pushed to `main`. It opens or updates an issue when
npm reports vulnerable dependencies. Run `mise run audit:dependencies` to
audit the lockfile locally.

`mise run lint` includes React Doctor. `mise run test` runs the test suite.
Repository tests, script tests, server tests, and the browser-based suites
run in parallel lanes. The browser-based suites share one browser installation.
System and acceptance tests share one site build in the full run. The database
tests need the servers that `mise run setup` starts. To restart them, run
`mise run //apps/web:db:up`. Each database suite
[uses its own test database](docs/project-practices.md#site-tests).

If a stage fails, run the rerun commands the summary prints. After fixing the
failures, run `mise run test` again. See the
[individual test commands](docs/project-practices-tests.md#local-test-runs).

GitHub Actions runs lint, repository tests, script tests, server tests, UI
integration tests, built-site tests, and migration upgrades in separate
workflows. The Built-site tests workflow runs system and acceptance tests
across two Playwright shards. The `test-built-site` check requires both shards
to pass.

Open an individual job for its test output. Download the `test-timings-*`
artifacts for JSON reports, including one report per Playwright shard.
Failed browser tests also publish a Playwright report per failed shard or
Vitest browser attachments. Actions keeps these artifacts for 30 days.

To exercise a suspect test on Linux under CPU load, open **Browser stress**
in Actions and select **Run workflow**. Give it the test file path relative to
`apps/web`, a browser and the number of repetitions. The
`browser-stress-results` artifact has the reports and failure diagnostics.

### Required checks

Open pull requests directly into `main`. Branch protection applies to everyone
and requires `lint`, `test-repository`, `test-scripts`, `test-server`,
`test-ui-integration`, `test-playwright-helpers`, `test-built-site`,
`migration-upgrade`, and `preview`.

CI runs the full suite, including [quarantined tests](docs/project-practices-tests.md#quarantined-tests).
For pull requests from branches in this repository, the `preview` job builds
and smoke-tests the proposed merge in Vercel's Preview environment. Pull
requests from forks run CI and skip the preview job.

A merge into `main` starts the production [Release workflow](.github/workflows/release.yml).
Follow the release from the repository's Actions tab.

For a new required job, update the required checks for `main`. If the job
lives in a new workflow, add the workflow to `scripts/ops/required-checks.ts`.
When replacing required checks, wait for the new checks to report on the
rollout pull request, then update branch protection before merging it.
To compare branch protection with the workflow jobs, run:

```sh
mise run ops:required-checks
```

## Production database

After signing in with `vercel login`, run these commands from the repository root:

```sh
mise run ops:link
mise run ops:env production
mise run ops:query production "select count(*) from quests"
```

`ops:link` links the local checkout to the `drudgery-downfall` Vercel project.
`ops:env` saves the environment variables to a private file outside the checkout.
`ops:query` uses that file to run one SQL statement in a read-only transaction and prints the rows as JSON.
`ops:env` and `ops:query` also accept `preview` and `development`.

The Vercel operations tasks use your local `vercel login` and Vercel project settings. GitHub Actions uses separate [deployment credentials](docs/project-practices.md#github-deployment-environments). The `ops:required-checks` task uses your local `gh` login to read the checks required on `main`.
