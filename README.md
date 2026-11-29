# Project Buddy

Project Buddy is a web app that turns doing tasks and brainstorming into an adventure.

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
ShellCheck, and repository and app code with Biome and TypeScript. It audits
the npm lockfile and checks whether the site's tables need a migration. To
generate one, run `mise run //apps/web:db:generate` and include its output in
the PR. GitHub also reviews dependency changes against the PR base.

`mise run test` runs the full suite. Locally, the fast checks and the server tests
run alongside the browser lane, which runs Vitest and then Playwright. The
database tests need the servers that `mise run setup` starts
(`mise run //apps/web:db:up` starts them again). When a server can't start,
`db:up` and `mise run doctor` say why, such as the program that holds its
port. Each suite makes its own
[test database](docs/project-practices.md#site-tests).

If a stage fails, run the rerun commands the summary prints. Run `mise run test` again after fixing the failures. To run only the browser and Playwright suites, use `mise run test:e2e`.

In GitHub Actions, Vitest browser tests and built-site Playwright tests run
on separate runners. The required `test` check verifies the job results and
the current run's use-case evidence. Open an individual job for its test
output or download the Playwright report from a failed system job.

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
