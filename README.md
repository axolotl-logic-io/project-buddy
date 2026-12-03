# Project Buddy

Project Buddy is a web app that turns doing tasks and brainstorming into an adventure. Production runs at <https://buddy.axolotl-logic.io>.

[Glossary](docs/GLOSSARY.md)

## Local development

Install mise and Docker with Compose, then start Docker. From the repository root, run:

```sh
mise trust
mise install
mise run setup
mise run dev
```

Run `mise run sign-in-link` in a second terminal in the same checkout and open the printed link to sign in. The development server and the sign-in link use a port derived from the checkout. To choose a port yourself, set `PORT` in both terminals.

Each branch has a development database of its own, made and migrated when you run `mise run dev`. `mise tasks` lists every task, and `mise run db:prune` drops the databases of deleted branches.

## Tests

```sh
mise run lint
mise run test
```

`mise run lint` checks workflows with actionlint and zizmor, shell scripts with
ShellCheck, and repository and app code with Biome, ESLint, and TypeScript. It
also checks whether the site's tables need a migration. To generate one, run
`mise run //apps/web:db:generate` and include its output in the PR. GitHub also
reviews dependency changes against the PR base.

The **Dependency audit** workflow checks the npm lockfile daily and on lockfile
changes pushed to `integration` or `main`. It opens or updates an issue when
npm reports vulnerable dependencies. Run `mise run audit:dependencies` to
audit the lockfile locally.

`mise run test` runs the full suite. Locally, the fast checks and the server tests
run alongside the browser lane, which runs Vitest and then Playwright. The
database tests need the servers that `mise run setup` starts
(`mise run //apps/web:db:up` starts them again). When a server can't start,
`db:up` and `mise run doctor` say why, such as the program that holds its
port. Each suite makes its own
[test database](docs/project-practices.md#site-tests).

If a stage fails, run the rerun commands the summary prints. Run `mise run test` again after fixing the failures. To run only the browser and Playwright suites, use `mise run test:e2e`.

In GitHub Actions, Vitest browser tests and built-site Playwright tests run
on separate runners. The `test` check verifies the other jobs' results and
the current run's use-case evidence. Open an individual job for its test
output. Download the `test-timings-*` artifacts for each run's JSON reports,
or download the Playwright report and Vitest browser attachments when a browser
suite fails. Actions keeps these artifacts for 30 days.

To exercise a suspect test on Linux under CPU load, open **Browser stress**
in Actions and select **Run workflow**. Give it the test file path relative to
`apps/web`, a browser and the number of repetitions. The
`browser-stress-results` artifact has the reports and failure diagnostics.

### Required checks

Branch protection requires every check below from GitHub Actions. A pull
request can merge only when each one passes.

| Branch | Required checks | Bypass |
| --- | --- | --- |
| `integration` | `lint`, `test-fast`, `test-server`, `test-browser`, `test-system`, `migration-upgrade` and `test` | Admins can merge past a failing or missing check. |
| `main` | The same seven, and `preview` | None. No one can merge past a failing or missing check or push directly, admins included. A broken release needs a fix or a revert that passes the checks. |

The first seven come from `.github/workflows/ci.yml`. The `preview` check
comes from `.github/workflows/integration.yml`, which runs on each
`integration` commit. GitHub counts a skipped check as passed, so the `test`
job fails when any other job doesn't succeed, such as a skipped
`migration-upgrade` on a pull request.

CI's `test-quarantined` jobs run the [quarantined tests](docs/project-practices-tests.md#quarantined-tests)
on pull requests into `integration`. Each lane has its own runner. These jobs
are advisory.

To add a CI job, add it to the `test` job's `needs` and to its result check.
Then a repository admin adds it to both branches' required checks. To list
what branch protection is missing, and the commands that fix it, run:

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

`ops:link` links the local checkout to the Project Buddy Vercel project.
`ops:env` saves the environment variables to a private file outside the checkout.
`ops:query` uses that file to run one SQL statement in a read-only transaction and prints the rows as JSON.
`ops:env` and `ops:query` also accept `preview` and `development`.
