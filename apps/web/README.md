# Project Buddy web app

## Tests

### Test a PostgreSQL upgrade

When a pull request changes `drizzle/`, CI applies the base branch's
migrations to a scratch database, seeds accounts, quests and tasks, then runs
the candidate's Release migration command. It checks the saved records and
reads the account through the application store.

With the [test database server](compose.test-db.yml) running, use the
candidate checkout to run the same check against a local base revision.

```sh
MIGRATION_BASE="$(git merge-base HEAD origin/integration)" mise run //apps/web:test:migration-upgrade
```

For a stacked pull request, use its target branch in place of
`origin/integration`. Update the fixture for any intended data transformation.
The seed SQL must work with the base revision's schema.

### Run the Lighthouse audit

With the [test database server](compose.test-db.yml)
running and Playwright Chromium installed, run the opt-in Lighthouse audit.

```sh
mise run //apps/web:audit
mise run //apps/web:audit --page quests --samples 1
```

Playwright system tests and audits share the checkout's system test database
and build. Their launcher uses Perl to hold a lock while it resets the database,
builds the site, and serves it. If another launch reports that a run is already
active, retry after that run stops.

Use `--profile phone|desktop` to select one device profile and `--samples N` to
change the default of three samples per page and profile. The command prints
medians and min–max ranges and writes `summary.json` and Lighthouse JSON reports
to the temporary directory it names. Use `--compare DIR` with a previous run's
directory to see changes against that run. Changes smaller than the previous
range are marked as noise.

## Measure performance

With the same test database server and Chromium, run this command for a
performance summary:

```sh
mise run //apps/web:audit:performance
```

The command measures each audited page and action once on phone and desktop
profiles. It reports Largest Contentful Paint (LCP) on cold and warm page loads,
Interaction to Next Paint (INP) on clicks, and Cumulative Layout Shift (CLS).
Navigation rows include the time until the destination content appears.
Product action rows include the approximate time until the browser displays
the expected result. A dash means Lighthouse returned no INP for that click.
The measurements come from a local Chromium run.

To shorten an optimization loop, select a page or action and one device
profile. For a baseline, collect more samples and keep the path printed under
`Audit JSON`. Pass that directory to `--compare` on a later run with the same
filters.

```sh
mise run //apps/web:audit:performance --page quests --profile phone
mise run //apps/web:audit:performance --action start-performance --profile phone --samples 3
mise run //apps/web:audit:performance --action start-performance --profile phone --samples 3 --compare BASELINE_DIR
mise run //apps/web:audit:performance --help
```

`BASELINE_DIR` is the directory from the earlier run. Each run writes
`summary.json` with medians, ranges and sample counts, plus the raw Lighthouse
reports.

## Test output

Each Playwright system test or audit run keeps its diagnostics under
`apps/web/playwright-runs/<run-id>/results/`, including a trace of each
failing system test. On CI, the system tests also
write an HTML report in the same run's `report/` folder. CI uploads both
folders when the test job fails. Each server test, system test, or audit run
starts with a fresh outbox under `apps/web/test-email-outbox/`. CI's
diagnostic upload excludes that directory.

The system tests run in Chromium. Tests tagged `@webkit` also run in WebKit,
such as Back and Forward and forms without JavaScript. To run a test in
WebKit too, add the tag.

Each stage of `mise run //apps/web:test` prints its wall time. The system
tests also print how long the site's build took and how long the tests ran
once the web servers were ready. To list the 15 slowest tests and spec files
too, run the system tests with the durations reporter:

```sh
mise run //apps/web:test:system -- --reporter=list,./scripts/test-env/playwright-durations.ts
```

That list replaces the run's usual reporters, so a failure prints no rerun
command.

To rerun only the failed tests from an earlier Playwright run, pass
`--last-failed --last-failed-file` followed by the path to that run's
`results/.last-run.json`.
