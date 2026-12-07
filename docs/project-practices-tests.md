# Project Buddy test practices

Use this guide to plan and audit the site's test suites. The [test levels](project-practices.md#tests) describe how much of the system a test runs. The categories below describe the behavior it protects. Use the smallest [site test lane](project-practices.md#site-tests) that can exercise the risk.

## Local test runs

Run `mise run test` before opening a pull request. To run one suite from
the repository root, use its task:

| Task | What it tests |
| --- | --- |
| `mise run //apps/web:test:repository` | Component logic, repository checks, and Node and Vite integrations. |
| `mise run //apps/web:test:scripts` | GitHub workflow, local test runner, and operations scripts. |
| `mise run //apps/web:test:server` | Server entry points, permissions, and persistence against the test database. |
| `mise run //apps/web:test:ui-integration` | Rendering and interaction in a real browser. |
| `mise run //apps/web:test:playwright-helpers` | Playwright helpers against pages the tests supply. |
| `mise run //apps/web:test:system` | Application behavior that depends on the built site. |
| `mise run //apps/web:test:acceptance` | Acceptance scenarios through the built site. |
| `mise run //apps/web:test:built-site` | System and acceptance tests against one site build. |

The repository and script tasks map to the `test-repository` and `test-scripts`
required checks, respectively. Migration upgrade runs separately when CI has a
base revision to upgrade from. The full local run uses `test:built-site` to
share one build and test database between system and acceptance tests. In CI,
the Built-site tests workflow splits both suites across two shards. The
Playwright output and timing reports identify each test by its suite folder.

The Playwright helper self-tests live in
`test/component-integration/stable/`. The Playwright task selects their specs
and runs them against pages supplied by the tests. Vitest runs the browser
helper tests in the same folder through UI integration. The
`test-playwright-helpers` job in the UI integration workflow is a required check.

### System integration tests

Use `test/system-integration/` for built-site tests against real external
services. Run them explicitly. The default local run, required checks, and
browser stress workflow use test fixtures and service substitutes.

The Zotero Web API test needs a test library with a uniquely named collection
and a reference with a recognizable title. In your local environment, set
`PB_ZOTERO_TEST_KEY` to a read-only key for that library,
`PB_ZOTERO_TEST_COLLECTION` to the collection name, and
`PB_ZOTERO_TEST_REFERENCE` to the reference title. To run the test:

```sh
mise run //apps/web:test:system-integration
```

The test uses the local test database and email outbox. In the built site,
**Create and sync** reads the collection from Zotero and opens its List page.

`mise run test`, the individual test tasks, and the Lighthouse tasks share one
lock across this user's Project Buddy checkouts on the machine. The lock
covers runs filtered to a file, too. A second run waits and prints the task,
process ID, checkout, and start time in UTC of the run holding the lock.
The operating system releases the lock when the processes holding it exit,
even after a forced stop. The lanes started by a full run share its lock.
GitHub Actions runs without the local lock.

In shell tests, match output by content. For a stage's report, use
[block_contains_lines](../apps/web/test/component-integration/scripts/output-test-kit.sh)
to check exact lines between the stage result and the next unindented line.
The repository lane checks shell tests for grep context options.

To replay a shuffled Vitest failure, copy the reporter's `RERUN` command.
It keeps the seed and reruns the whole file so earlier tests run in the
same order.

While a local task holds the lock on macOS, `caffeinate` prevents idle system
sleep for the life of that task's process. Other operating systems need no
extra command.

### Stress runs in Docker

From `apps/web`, run `mise run stress -- --help` for the lane, commit, and
load options. Stress runs reserve Docker across this user's checkouts.
A second launch waits until Docker is free. Pass `--no-wait` to fail
immediately when another session holds the reservation or a stress runner
is still running. The operating system releases the reservation when the
launcher exits.

To add CPU contention independently of the number of copies, set
`--cpu-load-workers N`. The harness starts N busy workers per copy during
the lane and records that setting in the session summary. Use the same
worker count and CPU set when comparing two commits.

The harness checks concurrency against measured per-copy peaks before it
starts a runner. A run that records an out-of-memory kill or exits 137
makes the session fail. The summary marks its results as incomplete and
excludes its test outcomes from failure rates. Raw reports stay in the
run directory.

### Scratch directories

Use `scratchDirectory` and `ensureScratchDirectory` from
`test/support/scratch-directory.mts` for filesystem fixtures. Remove the
fixture in cleanup. Fixtures live in the operating system's temporary
directory by default. When a tool needs to resolve the checkout's
dependencies or Git metadata, pass `{ inCheckout: true }` to use the
ignored `.test-scratch/` directory at the repository root. It sits above
the site's test discovery and source globs. Use `copyScratchTree` to copy a
directory tree into a scratch directory.

### Subprocess deadlines

Call `subprocesses()` from a Vitest test or its per-test helper in
`test/support/subprocess-test-kit.mts`. The kit reads the current test's
budget and applies it in full to each subprocess. The deadline error names
the test and its budget. Pass the test's `signal` to stop the process if
Vitest cancels the test or reaches its own deadline. The Lighthouse command uses the
budget shared with its Playwright configuration.

The repository lane's `repository` and `vite-integration` projects use the
same budget. The Vite guards start their servers in the test process, so
Vitest applies the deadline to the whole test.

### Test server addresses

Bind test HTTP and HTTPS servers to loopback on port zero so the operating system
chooses a free port. Give each run's clients a request header or URL prefix
unique to the run. Reject requests without it before they reach application
routes, fake service state, or test measurements. The Playwright site and
Vitest browser server use a header. The site also accepts Chromium's unmarked
manifest GET when its referrer and fetch metadata identify the same test
origin. Lighthouse can issue this request with a fetch destination of
`empty` and mode `cors`. The Zotero and Vercel fakes and the Next cache
regression fixture use private URL paths. Playwright gets its servers'
addresses from their startup output after they bind.

The Playwright site serves HTTPS on localhost so every browser can use
the site's Secure session cookie. The Zotero and Vercel fakes use HTTP
for requests from the site server.

The Compose PostgreSQL test server keeps its shared port so checkout tasks can
find it. PostgreSQL uses its own wire protocol. The database collision test
deliberately occupies a known port with a bare TCP socket. The `next dev`
startup test uses a random port and exercises Next's own CLI and exact public
and page URLs. The Lighthouse browser's DevTools listener also
uses a random port. Chromium owns that listener and Puppeteer uses its DevTools protocol.

### Test run isolation

Each Playwright run generates a fresh self-signed localhost certificate
and private key with OpenSSL. The public certificate stays beside the
test results in the run's ignored `playwright-runs` directory. The
server removes the private key file after reading it. Chromium system tests
and Lighthouse runs use the run's public-key pin so Chromium can accept
the certificate during the TLS handshake. WebKit and Firefox use
Playwright's project setting to accept the certificate. Node workers trust it through
`NODE_EXTRA_CA_CERTS`. Next.js trusts the same certificate when it fetches
its own redirects.

## Cross-suite tags

Test folders and runner projects set suite membership. Use a tag when someone
can select a specific behavior for a rerun or review:

| Tag | Behavior to verify |
| --- | --- |
| `discoverability` | Content and controls expose the roles, names, descriptions, and relationships a user needs. |
| `keyboard-focus` | A user can reach, operate, and leave controls with the keyboard. |
| `feedback-recovery` | A user can tell what happened and recover from failure. |
| `navigation-context` | Navigation opens the intended view and restores relevant context. |
| `visual-pointer` | Layout, motion, and pointer or touch input work where they affect use. |
| `@webkit` | A Playwright test also runs in WebKit, for example when the browser handles history or a form without JavaScript. |

UI integration runs in Chromium, WebKit, and Firefox, including the touch and
time zone projects. Chromium and Firefox run every built-site spec. WebKit runs
the built-site tests tagged `@webkit`. Playwright helper self-tests run in all
three engines. The opt-in Zotero Web API test runs in Chromium and Firefox.

Select a tag with `--tagsFilter` in Vitest and `--grep` in Playwright. Pass a
project to select an engine:

```sh
mise run //apps/web:test:ui-integration -- --project 'ui-integration* (webkit)' --tagsFilter keyboard-focus
mise run //apps/web:test:built-site -- --project=chromium --grep @keyboard-focus
mise run //apps/web:test:system -- --project=webkit --grep @webkit
```

For product flows, locate controls through their accessible roles, names, labels, or exposed text. Use keyboard input when reachability, activation, or focus is the behavior under test. Verify outcomes through exposed content, values, states, focus, or status messages. Use layout or pointer measurements when the behavior depends on them.

Run the axe-core audits by file with `mise run //apps/web:test:system -- test/system/accessibility.spec.ts`. These scans cover built pages and interactive states. Use a real screen reader when the behavior depends on what it announces or when it announces it. Test runner guards, broad accessibility scans, and Lighthouse runs have their own purpose. Review those against the risk they cover.

## Mocks and observable outcomes

UI integration, system, and acceptance tests of product flows must verify an outcome the user can observe. Mock calls may support that assertion. A test may verify calls alone when the request, its absence, or its frequency is the behavior promised at the boundary under test. Cover that behavior at the lowest level that can exercise it.

For example, a mock can return a refusal so the test can verify that Quick Add restores the draft. Clicking Sign out and checking that an action was called adds no evidence beyond a system test that verifies the session ended. A visit reporting test can check how often the browser reports when duplicate requests are the regression it protects against.

### Mock setup

Vitest resets every mock to the implementation it was made with before each test (`apps/web/vitest.mock-isolation.mts`). So set up each answer a test relies on in the test or its `beforeEach`, never at the top of the file or in `beforeAll`. In the browser tests, the default of every Server Action throws `Mock <name> in this test`, so a test that reaches an action supplies its answer.

Create mutable fakes in the test or a per-test helper. The Timer kit's `renderTimer` and `renderSetup` give each render its own clock and return a way to advance it. Keep shared schedule values at module scope and create the running Timer inside the test.

To wait for a mocked action, hold its next call with `holdAction` (`test/support/hold-action-test-kit.ts`). Await its `called` promise for the call's arguments, then give the reply with `answer`. Don't poll a mock's calls with `expect.poll` or `vi.waitFor`.

To draw random inputs, use `seededRandom` (`test/component/seeded-random-test-kit.ts`). A failing test names its seed, which draws the same numbers again.

### Quick Add and server email pilot

Exercise the real behavior that owns the contract. Supply controlled inputs, clocks, and local service substitutes at its boundaries. Render Quick Add with controlled replies to check pending feedback, success, draft recovery, and focus. Use the built site to check that the Server Action saves the list item in the intended list.

For the server email cases, let the real email code deliver to the test outbox. Read the delivered message or check that the outbox received none for the request. Cause a failure at the transport boundary when the test covers recovery.

## Stable reads

System tests share one deadline for actions, assertions, and readiness
waits. Use web-first assertions to wait for the outcome of a server action
or navigation. A settled page has finished its current layout and motion.
An outstanding server response can still change it.

Use the verbs in `apps/web/test/support/stable/playwright.ts` to open a page and interact with controls. The verbs wait for hydration where the action needs handlers. After an action, they wait for the layout, fonts and finite animations that are still progressing to settle. Use a web-first assertion on the outcome to wait for server replies or client navigation. Pass `destinationUrl` to `open` when the requested route may stream a redirect, so it waits for the destination before checking hydration and layout.

Use `boxOf` and `scrollOf` when the test measures a finished layout. Use `boxOfNow` only when the test measures motion. Before reading a finished page through another API, such as an axe scan, use `settled`. Supply the expected title when a navigation changes it, and a destination locator for routes that share a title. This lets the scan wait for the destination even while Next.js replaces its metadata. A scan without an expected title can report a missing document title.

When a test holds a response or measures an intermediate state, pass `state: "pending"` to the action that starts it. When a test works with server HTML before or without hydration, pass `state: "server"`. In that state, `open` waits for the main content to become visible, including when a browser without JavaScript refreshes a streamed page. Pass `waitUntil: "commit"` to inspect the first document before it finishes loading.

For readiness that has no event or observable DOM state, such as ornament masks painting, use `waitForCondition` from `apps/web/test/support/stable/playwright.ts` in Playwright, or from `apps/web/test/support/stable/browser.ts` in Vitest browser tests. In Playwright, the predicate runs in Node and can use `page.evaluate` to observe the page. Name the condition and set its limit below the test's timeout. The error names the condition that never appeared. For a rendering update alone, use `nextRenderingUpdate`.

In Vitest browser tests, use `expect.element` to wait for an observable state, `setViewport` to resize the page and `tabForward` for keyboard focus. Use `boxOf` for a finished layout and `boxOfNow` when measuring motion or taking several readings after one call to `settled`.

Use the kits under `apps/web/test/support/parts/` to work with the site panel, quest panel, Quick Add and Timer preferences. The kits own the controls' locators and use the runner's stable verbs. Playwright reports each kit action as a named test step.

Use `syncZoteroList(page)` from the Zotero Playwright kit to choose **Sync**. The kit waits for the sync reply and for the List page to re-enable **Sync**. Then assert the references, notes or feedback the scenario expects.

Use `scope.getByRole(...named(role, name))` to match the whole accessible name. Pass `containing(text)` as the name when the stable part of a name is all the test knows. Use the copy constant when the name or text comes from the site. Scope a locator to a landmark or part when more than one element has the same role and name. In Playwright, use `toHaveText([...])` when the order of a collection is the outcome.

Keep CSS selectors in the part kit and comment on the product gap each one covers. Add an accessible name in the product when it helps users find the same element.

## Test clocks

Pass an explicit instant to date calculations and stores that already accept a `Date`. When a workflow reads the time at more than one point, pass a `Clock` from `src/clock.ts` so the test controls those reads. A fixed calendar date is suitable for formatting, leap-day and time-zone cases when the test controls the clock that reads it.

When the site reads rows against PostgreSQL time, seed them with [`testDatabaseTime`](../apps/web/test/support/test-database/clock-test-kit.ts). It samples the active test database's `now()` and can offset it by a number of days. For related rows, sample once and derive their dates and expected output from that instant. Use the appropriate quest owner's time zone to derive a quest day. If a product read already exposes the quest's today, you can use that value directly.

A repository guard checks date inputs to live entry points, Playwright fills and navigations, and timestamps on fixture writes. It follows local variables and object properties. When introducing a date input to a live entry point, add it to the guard's boundary list. Run the guard with `mise run //apps/web:test:repository -- test-clock`. [Clock guard](../apps/web/test/component-integration/scripts/test-env/test-clock.test.ts)

## Audit checklist

1. Identify the use case or regression and the observable outcome. Assign the primary category to each product test, including parameterized cases.
2. Confirm that the test runs at the smallest level that can exercise the risk. Use a system test when the outcome depends on the built site, such as a Server Action redirect or browser history.
3. Identify the assertion that would fail if the intended behavior broke. Check that it measures the outcome, including when earlier assertions only establish setup.
4. Review each mock assertion. Check whether it supports the observable outcome or verifies a promised boundary behavior.
5. Compare tests of the same outcome through the same entry point. Keep one primary test and preserve distinct risks or assertions when consolidating.
6. Record a disposition for each finding. Keep useful coverage, remove redundant cases, rewrite weak assertions, extend an existing case for missing assertions, or write a case for an uncovered risk.

Record each finding with the test or use case, its category, the regression, the proposed change, and the coverage that will remain.

## Category tags

Use runner tag metadata on each product test or on a suite whose cases share the same category. Preserve use-case titles so the existing use-case check can still find them. Vitest uses `tags: ["keyboard-focus"]` and Playwright uses `tag: "@keyboard-focus"`. See the [Vitest tag guide](https://main.vitest.dev/guide/test-tags) and [Playwright annotation guide](https://playwright.dev/docs/test-annotations#tag-tests).

During review, check that each product test has one category and that the tag matches what the test proves. Use the suite tag only when every case in the suite shares that category.

## Quarantined tests

A quarantined test is a flaky test tracked by an open issue. Every CI run
includes quarantined tests, and a failure blocks the pull request. Use the
quarantine locally to run flaky tests together while fixing them.

Each runner marks a quarantined test with a tag in the test's options.
The list in `apps/web/test/quarantine.mts` gives each test's issue and the date
it was quarantined. The test logs and job summaries record the quarantine mode
and each quarantined test's result.

### When to quarantine a test

Quarantine a test only when all of these are true:

- The test fails intermittently on code that is correct, and passes on other runs of the same commit.
- An open issue describes the flake, with the failing run.
- Fixing the flake now would hold up other work.

Never quarantine a test that fails because the code is wrong, or one that fails every time. Fix the code or the test instead.

### Quarantine a test

1. Open an issue about the flake, or find the open one, and link the failing run.
2. Tag the test, or the group around it:
   - In a Vitest file, add `"quarantined"` to the test's `tags` option, such as `test("keeps its place", { tags: ["quarantined"] }, () => {})`.
   - In a Playwright spec, add `"@quarantined"` to the test's `tag` option, such as `test("signs out", { tag: "@quarantined" }, async () => {})`.

   A tagged group quarantines every test in it, and a tagged `test.each` quarantines every case.
3. Add an entry to `apps/web/test/quarantine.mts` with the test file, the test's titles, the issue number, and today's date as YYYY-MM-DD.
4. Open the pull request into `main`.

The quarantine check in `test:repository` fails when a tagged test has no entry, when an entry has no tagged test, or when the tag sits anywhere but a test's options. Give the tagged test and each group around it a literal title, so the entry can name it.

### Take a test out of quarantine

To take a test out of quarantine, fix the flake's cause in a pull request that removes the test's tag and its entry in `apps/web/test/quarantine.mts`. Then close the issue.

### Run the quarantined tests yourself

To skip the quarantined tests in a local run, set `PB_QUARANTINE=skip`:

```sh
PB_QUARANTINE=skip mise run test
```

To run only the quarantined tests in a lane, such as when checking a fix, set `PB_QUARANTINE=only`:

```sh
PB_QUARANTINE=only mise run //apps/web:test:built-site
```

`PB_QUARANTINE` accepts `run`, `skip`, or `only`. The default is `run`.
