# Project practices

These rules apply across the repository. Site paths are relative to `apps/web/` unless they name a root file.

## Design

Follow John Ousterhout's *A Philosophy of Software Design*:

- **Deep modules:** small, simple interfaces over substantial functionality. No pass-through methods, no thin wrappers that only rename, no classes that exist only to hold one call.
- **Information hiding:** each design decision lives in exactly one module, for example a storage layout, a wire format or an error classification. Callers don't know the schema, the provider or the format.
- **Pull complexity downward:** a module handles its hard cases itself rather than pushing them to callers through options or extra steps.
- **Define errors out of existence:** prefer interfaces with no error case. An unknown or malformed id is "not found" (`undefined`), not an exception; deletes are idempotent.
- **Different layer, different abstraction:** layers each speak their own vocabulary. Avoid temporal decomposition, which splits code by the order things happen rather than by the knowledge they hide.
- **Somewhat general-purpose:** interfaces fit today's needs without baking in one caller's special case.
- **Comments:** interface comments say what a module does and promises, not how. Implementation comments explain only what the code can't. Names are precise and consistent across the codebase.
- **Strategic, not tactical:** leave the code a little better designed than you found it.
- **A change is complete:** it updates the tests and docs it affects. Build on useful existing work instead of restarting.

## Types

- No `any`, no non-null `!`, and no `as` casts except at one validated boundary.
- Parse external data at the boundary with zod and use the parsed types inside it.
- Domain ids get their own types where they could be mixed up.

## Lint

- **No dodges:** satisfy a rule through better design, never through tricks that slip past it, such as computed keys, bracket reads or `process.getBuiltinModule`. Never weaken a test, check, lint rule or type to get a pass.

### Patterns the rules force

- Regexes are top-level, named and use the `u` flag.
- Parameter and return types are explicit; interfaces use property-style signatures; exports come last in a file; keys from an index signature are read by destructuring.
- No ternaries. No `void` on promises.
- `noSecrets` flags long camelCase identifiers in strings, so a `describe` names the behavior or command, not a long function name.

## Tests

Tests are sorted by the ISTQB (CTFL v4.0) test levels. A test lives in `test/<level>/`, under the path its subject has. A helper that more than one level uses lives in `test/support/`; one that a single level uses sits beside its tests.

| Level | Tests | Folder |
| --- | --- | --- |
| Component | one component on its own | `component/` |
| Component integration | components together, or one with a real dependency such as a database, a browser, Git, the filesystem or a subprocess | `component-integration/` |
| System | the whole built program through its entry points, with external services faked | `system/` |
| System integration | the program against real external services; opt-in, never in the default gates | `system-integration/` |
| Acceptance | an issue's Gherkin scenarios, one test each, through the built program's entry points | `acceptance/` |

- **A flake is a failure**. Fix the cause or the measurement; never rerun until it passes. A passing repeat adds no evidence, and no test may depend on timing. While its fix is in progress, a flake with an open issue can be [tracked in quarantine](project-practices-tests.md#quarantined-tests). CI still runs it.
- **Fix a known flake first, on its own,** before other work that would trip on it. A flake left open costs a run in every branch that meets it.
- **Test a feature or reproduce a bug, not an implementation.** A test checks behavior that a user or caller relies on, or reproduces a bug that was fixed. It doesn't pin private helpers, call order, internal state or wording that nothing relies on.
- **No tautological tests.** A test that can't fail while the code is wrong proves nothing: one that checks a mock returns what it was given, compares a value with itself, or re-proves the language or framework. Delete it, or rewrite it to check an outcome.
- **Tests don't need frequent maintenance.** A refactor that keeps behavior breaks no test. A test that breaks on most changes to its subject is testing the implementation; rewrite it against the outcome.
- **No timed waits; mock time.** A test never sleeps or polls on a timer for something to happen. It awaits the event itself, such as a promise, a process exit, a file change or a FIFO. Code that waits or reads the clock takes its clock or delay as a parameter, so tests pass a fake one. A subprocess, which fake timers can't reach, gets short durations through its configuration. A deadline may only fail a test, never pace it.
- **Fake services are long-lived servers.** A fake external service, such as GitHub, runs as one server per test machine, and the program reaches it the way it reaches the real one. Don't start a process for each call.
- **Tests clean up.** A test stops every process it starts and puts a deadline on every wait.
- **Reuse the test kits.** Before writing a helper, fixture or fake, look in `test/` for one, and extend it rather than writing a copy.

## Secrets

Never print a `.env*` file. Never copy a secret into code, docs, logs, issues or commits.

## Product

- Never send requests to AI model companies.
- When introducing new functionality, add or update the relevant use cases in the same PR.

## Tasks

- Keep local resources isolated per checkout and discoverable without configuration. Test commands must derive their own database and port settings.
- Run the local database servers only from their Compose files. `mise run setup` from the repository root starts them as part of preparing a checkout. To start or restart them on their own, run `mise run //apps/web:db:up`. Never start a PostgreSQL server of your own in their place, such as an embedded or Homebrew one. The tests would run against a build other than the pinned image, and its data would outlive a reset. If Docker isn't running or a server's port is held, report it instead of working around it.

## Site design

- Define a named page component in each `page.tsx`. Compose the page there and extract feature components and reads for the work they own. Put domain decisions in domain modules.
- Render the not-found view directly when a page or its child cannot find its data. Calling Next.js's `notFound()` during rendering can abort a Suspense boundary after the response has started. When the document needs HTTP 404, decide it in the request gate before Next.js streams the page. The Biome rule also covers shared components and helpers. Server Action modules can still use `notFound()` to handle form submissions.

### Web module boundaries

- Keep Next.js entry points and route assets in `src/app/`. Route files import their implementation from other layers.
- Put callable Server Actions in `src/actions/` and declare `"use server"` at the module level. Client code can import these entry points. Put types that cross between those entry points and their callers in `src/shared/contracts/`.
- Keep project imports in global shared modules within `src/shared/`. Each layer's own `shared/` directory serves only that layer. Shared domain and contract modules do not depend on presentation.
- Put database access behind feature operations. Pages and server views can render Client Components and call reads. Server code calls the operation it needs directly. Send writes through Server Actions or write handlers. Split mixed stores into read and write modules when rendering needs to import them.

## Site UI

- Put new copy in its area module under `src/shared/presentation/copy/`. Give each section one `<SECTION>_COPY` export and import it directly.
- Size touch targets with `--target-size` so appearance spacing changes cannot shrink them.
- Keep all CSS imports and rules in cascade layers. Declare every custom property you read.
- Reuse the building blocks in `src/shared/presentation/ui/` and `src/client/shared/ui/` for shared UI patterns. Define recurring variants and interaction styles in the building block with token-backed Tailwind utilities. Keep feature layout at the point of use.
- The root layout uses `PageFrame` from `src/shared/presentation/` to set the page width and gutters. Use `PageWorkspace` for shared content insets, and set feature-specific grids and docks inside the feature.
- Use the theme contract for color, typography, spacing and other appearance values. Set semantic token values where the theme defines each appearance. The contract exposes those tokens to Tailwind.
- Use `useNotification` for completed actions and failures that need no inline correction. Put recovery actions such as Undo in the notification with its message. The notification stays above the bottom of the page until the user dismisses it, another notification replaces it, or the user navigates.
- Use `Notice` for static page state, `FormStatus` for local progress and search feedback, and `Alert` for errors the user addresses in context. Keep field errors, hints, introductions and ordinary empty-state copy inline. Preserve focus if a submitted control disappears. Use `NoticeSlot` where content replacing other content would move the page below it.
- Meet WCAG AA in every appearance. At 320 px, the page must fit without horizontal scrolling. Keep targets at least 24 px and aim for 44 px where possible. Keep the composer above the keyboard and make every control usable without hovering.

## Site data

- **Store reads are cached; store writes expire them.** A store read runs under `"use cache"`, keyed by the acting user, and calls `keepRead` or a `keepGrimoire*` helper (`src/server/infrastructure/db/read-cache.ts`, `src/server/infrastructure/db/grimoire-read-cache.ts`), which tags it with the user's account and every grimoire it reads through, and gives a read of today a lifetime that ends at midnight. A store write calls `expireReads` with every account and grimoire it changed, after its transaction commits; a name, time zone or sign-up change calls `expireAccountReads`. Callers never name a tag. Server tests check that a write expires the reads it changes, for every user who reads them, with `writeExpiresRead` (`test/component-integration/test-database/read-cache-test-kit.ts`). Pages and layouts never write: a write while rendering is refused.
- **Migrations must work with the live build.** Add schema before deploying code that needs it. Drop schema in a later release after the live build stops using it.

## Site tests

Use separate tests or pass explicit cases for different paths through a test.
If a test needs a prerequisite to continue, assert it with
`requireTestCondition` from `test/support/test-condition.ts`.

See [Drudgery's Downfall test practices](project-practices-tests.md) for local test runs, product test categories, mock assertions, and the audit checklist.

- Give each use case a primary test in the lane that can observe its risk. Use the repository lane for behavior a component can establish on its own, UI integration tests for rendering and interaction, system tests for outcomes that depend on the built site and its router, acceptance tests for issue scenarios, and server tests for real server or database behavior that needs no page.
- Add a second test only for a distinct risk. Run a regression test with the bug present and confirm it fails for the expected reason.
- Run `mise run test` again after fixing failures.
- Inject only the storage fault the case exercises. Keep server and Playwright runs isolated in separate test databases.
- Add new pages to `PHONE_PAGES` in `test/component-integration/app/phone-pages-test-kit.tsx`.
- Find UI elements by role, label or text and assert what the user sees or can do. Scope Playwright alert locators to the page notice or its text so they skip Next.js's route announcer.

## Site production

- Production serves <https://drudgery.fun>. Before merging a change to the Release workflow's `PRODUCTION_HOST`, attach the new domain to the current production deployment in Vercel. The workflow checks the live deployment at that domain before it promotes the candidate.
- Production needs exclusive access to its Neon database. Use separate database access for Preview and Development. Keep test data out of production. Keep Claude available during smoke tests.
- Merging a pull request into `main` starts the Release workflow. It builds the candidate, verifies that it includes the live commit, applies and verifies migrations, promotes the candidate, and runs smoke checks. A retry checks the database even when the candidate already owns the production domain.

### GitHub deployment environments

Configure the repository's GitHub Environments before changing the workflows that use them. GitHub treats environment names as case-insensitive. For the initial migration, follow the [credential rollout on issue #1232](https://github.com/axolotl-logic-io/drudgery-downfall/issues/1232#issuecomment-7480681759).

| GitHub environment | Deployment branch rule | Secrets | Variables |
| --- | --- | --- | --- |
| `preview` | `refs/pull/*/merge` | `VERCEL_TOKEN`, `VERCEL_AUTOMATION_BYPASS_SECRET` | — |
| `production` | `main` | `VERCEL_TOKEN`, `VERCEL_AUTOMATION_BYPASS_SECRET`, `PRODUCTION_DATABASE_URL` | `PRODUCTION_DATABASE_ISOLATED` |

Use **Selected branches and tags** with a branch rule in each environment. The `preview` job runs on ready pull requests from this repository into `main` and skips Dependabot. It builds the proposed merge. The `production` environment serves the Release workflow on pushes to `main`. Both jobs use the repository variables `VERCEL_ORG_ID` and `VERCEL_PROJECT_ID` to identify the shared Vercel project.

GitHub controls which jobs receive these secrets. Vercel controls what the credentials can do. A Vercel token that can deploy to production keeps that access wherever GitHub stores it. An automation bypass secret can bypass Deployment Protection across its Vercel project. Give preview automation access only to code you trust with its Vercel credentials.

### Production database setup

Protect generated deployment URLs. Move Preview and Development off the production database and revoke any old credentials they can still use. Then set `PRODUCTION_DATABASE_ISOLATED` to `true` in GitHub's `production` environment.

If a migration or smoke check fails, fix the failure and retry the release. A Vercel rollback restores code only. Check schema compatibility before restoring an earlier deployment.
