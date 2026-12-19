# Web app source reduction plan

## Decision for review

Aim for at most 20,000 maintained production source lines with every current use case intact. At commit `d5ca36e14`, that requires deleting a net 42,022 lines, or 67.8%. Measure the replacements before committing to a rewrite. The completed changes and remaining gap are recorded under [Direct implementation](#direct-implementation).

## Baseline and trend

The count covers tracked TypeScript, TSX and CSS under `apps/web/src`, including comments, whitespace, theme rules, generated CSS, copy and database declarations. Those are all the source extensions in that tree at baseline. Fonts, licenses and icons are assets. Tests, release tooling and migration history have separate purposes and budgets. For scale, the web test tree has 66,912 lines and the Drizzle tree has 288,867 across TS, TSX, CSS, JS, MJS, MTS, SQL, JSON, CJS and JSX. Deleting a migration snapshot or trimming a test earns zero toward the goal.

From the repository root, count a committed revision with the command below. Replace HEAD with a commit ID for historical measurements. Charge any new source extension, template, handwritten configuration, generator or workspace package that takes over counted behavior to the same budget. Record third-party client bytes separately. Apply the normal formatter before measuring.

```sh
git ls-tree -r --name-only HEAD apps/web/src |
  rg '\.(tsx?|css)$' |
  while IFS= read -r path; do git show "HEAD:$path"; done |
  wc -l
```

| Snapshot | Commit | Source files | Lines | Components | App routes and global CSS |
| --- | --- | ---: | ---: | ---: | ---: |
| 2026-11-01 | bf312a88c | 316 | 21,884 | 3,688 | 3,953 |
| 2026-12-01 | a10e917a1 | 444 | 47,226 | 18,123 | 8,030 |
| 2026-12-11 | d5ca36e14 | 488 | 62,022 | 28,619 | 3,955 |

The December snapshots gained 14,796 lines. Components gained 10,496 while the app directory fell by 4,075. Essay domain code added 2,635, alongside 3,327 current lines of Essay components. Directory growth includes moves as well as new behavior. The latest six commits after `91c36d6fa` already reduced source by 4,315 net through changes including layout, passage dialogs, styling, day storage and retirement of the versioned API. Use the current interfaces as the starting point. Extrapolating those deletions would count completed work twice.

A literal duplication probe found only 244 participating nonblank lines across 22 files. It compared overlapping windows of eight stripped, nonblank lines across different files, required at least 140 characters per window, skipped windows with imports and counted each participating position once. This detects exact runs and misses renamed variables, equivalent workflows and repeats inside one file. Even the 244 includes the copy that must survive. A bulk text-deduplication pass has little support as a strategy.

## Budget by source owner

These ceilings allocate the target for planning. They are not measured savings estimates. Count each path once, even when one feature spans three owners. Report movements between owners and net savings across the whole change.

| Source under apps/web/src | Baseline | Proposed ceiling | Net cut from baseline |
| --- | ---: | ---: | ---: |
| components | 28,619 | 7,200 | 21,419 |
| app, including globals.css | 3,955 | 1,200 | 2,755 |
| ui and themes | 4,446 | 2,400 | 2,046 |
| lists and grimoires | 5,929 | 1,800 | 4,129 |
| zotero and essays | 7,006 | 2,750 | 4,256 |
| health, fights, streaks and experience | 4,910 | 1,900 | 3,010 |
| All remaining source, including db, accounts, rites and timer | 7,157 | 2,750 | 4,407 |
| **Total** | **62,022** | **20,000** | **42,022** |

The components ceiling requires removing three quarters of that directory. Its shared UI alone is 5,113 lines, leaving only 2,087 for every feature screen if it stays as written. Likewise, area-specific copy already takes 2,683 lines against a combined theme and UI ceiling of 2,400. If a pilot cannot simplify these areas while keeping their content and behavior, transfer budget from a demonstrated saving elsewhere or report a higher achievable total.

## First wave

The coordinator owns the ledger, lockfile and shared interfaces. Work from the reviewed base and record any intervening product changes. Each worker gets one row below, one checkout and one pull request. Merge each pilot independently, remeasure the integrated tree, then start work that consumes its interface. The coordinator owns integration changes where files overlap.

| Pilot and initial ownership | Change to try | Evidence required |
| --- | --- | --- |
| A. Passage entry. Start with components/quick-add.tsx (556 lines), list-item-dialog.tsx and list-item-form.tsx | Trace submission from Quick Add and the Add dialog to their action. Write out what each collects. Reuse one typed spell draft and existing form controls for common fields. Keep grimoire selection in Quick Add, cadence in the task flow and day selection in the prophecy flow. Replace the two callers and remove their old branches in the same change. | Quick Add from another page, checked task, Date step for a prophecy, duplicate refusal, retained input and focus after save. Start with quick-add.browser.test.tsx, quick-add.server.test.ts and quick-add-status.spec.ts. |
| B. Reordering. Own components/ui/placement.tsx (589 lines) | Keep its caller-facing operations stable. Compare an installed-code-only simplification with a small dnd kit implementation. Count sensors, custom collision detection and accessible placement controls that remain. Exercise all five importing files, including the Essay outline and pinned passages. | Pointer, touch, keyboard, cancel, gaps between tiles, above/below and left/right placements, persisted order and focus. Run zotero-reorder.touch.browser.test.tsx and zotero-reorder.spec.ts. Reject a package that only shortens the pointer path while multiplying caller code. [dnd kit project](https://github.com/clauderic/dnd-kit) |
| C. Activity. Own health/health.ts (1,500 lines) and health/health-store.ts (1,204 lines) | Trace one task check-off and one writing contribution through the store, replay and visible result. Compare the inputs and derived views. Prototype one typed chronological input to the existing replay if it removes repeated assembly. Keep event ordering, time zone and access decisions explicit. | Compare before/after output for the same histories, including equal timestamps, midnight, a backdated check-off, defeat and a member leaving. Run health.test.ts and health.server.test.ts. Report query counts as well as the net line delta. |

Use an experiment that can fail. Record the complete starting footprint, replacement lines, removed lines, files still required, before/after route bundle sizes for client changes, and behavior checks. A rejected implementation contributes zero savings. Commit only independently worthwhile changes. For new packages, check React/Next compatibility, license, maintenance, dependency audit and lockfile delta. Give the coordinator sole responsibility for landing dependency changes.

## First-wave results

The first swarm wave established zero verified savings from the 62,022-line baseline at `d5ca36e14`.

| Pilot | Result | Verified net savings |
| --- | --- | ---: |
| Passage entry | Source inspection found no common draft or submission path that would simplify Quick Add and the Add dialog. The worktree lacked Playwright. Server and acceptance coverage were unverified. | 0 |
| Reordering | After dependency installation, the retry removed two lines and passed nine existing browser cases. A follow-up check exposed an incorrect saved destination when pointer-up arrived before React committed the preceding pointer move. The change stayed in the pilot worktree. | 0 |
| Activity replay | The existing `PendingEntry` union and `replayTimeline` already form a shared chronological input and replay. The worktree lacked Vitest. Replay parity and query counts were unverified. | 0 |

The fast-release check dispatched pointer-down, pointer-move and pointer-up in one browser turn with pointer capture simulated. It moved the second row before the first. Chromium, Firefox and WebKit all saved the intended position at baseline. In the retry, all three used the previous render's destination and attempted to move the row to the end. A future design needs the latest target synchronously while keeping the insertion marker responsive. Add this sequence to any follow-up reordering pilot before accepting a reduction.

Fresh isolated worktrees need the workspace dependencies. Run `npm ci` at the worktree root before baseline checks. Browser tasks install their required browsers. Use the documented Compose task for database-dependent lanes. The pilots provide no basis for extrapolating toward 20,000. Require measured architectural savings before expanding the implementation.

## Direct implementation

The working tree has 61,450 lines, down 572 from the 62,022-line baseline and 41,450 above the goal. The first pass removed 276 lines, the second removed 182, and the third removed 114. The count includes all replacement TypeScript, TSX and CSS.

The combined production diff adds 1,595 lines and deletes 2,167, including the nine-line header panel context file. For example, the shared settings file grew by 117 lines and replaced the 149-line Essay settings file, saving 32 lines across the pair. The shared Passage items file grew by 52 lines as it took over rendering from the deleted 233-line Dates items file.

- Editable Passage pages share their search, Add form, row rendering and notices. Prophecies still group spells by day. The Passage page and pinned passage share their spell rows. Home shows recurring task streaks. [Editable passage](../apps/web/src/client/features/passages/editable-passage.tsx)
- A prophecy dialog opens with its source Passage and the day its calendar needs. Add and Edit use the source grimoire's day. Move opens with the destination grimoire's day and keeps the source grimoire's date formatting in its save notice. [Date operations](../apps/web/src/client/features/passages/date-dialogs.tsx)
- Quick Add uses the task already returned by the write to check it off, removing a second lookup against the grimoire's task number counter. Undo reverses the check-off separately. [Quick Add write](../apps/web/src/server/writes/passages/spell-store.ts)
- Zotero reference writes share access checks, locking and cache expiry. Sync and reference actions share validation and the conversion from store outcomes to feedback. Reordering still takes the collection lock first. [Reference writes](../apps/web/src/server/writes/zotero/zotero-passage-store.ts) and [Zotero actions](../apps/web/src/actions/zotero/zotero-actions.ts)

| Second-pass change | What disappeared | Net lines removed |
| --- | --- | ---: |
| Grimoire panel trigger | Document-wide header discovery, mutation observation, a hydration marker and manual DOM reparenting. A callback ref supplies the active header's portal target. | 37 |
| Passage and Essay settings | The standalone Essay dialog. The shared settings form keeps the applicable name limit, move controls and confirmation. | 32 |
| Zotero reference edits | Separate client transitions and server actions for checkmarks, burying and reordering. The same validated change drives the optimistic view and the save. | 78 |
| Quick Add | Separate loading and result flags, repeated selection lookups, and a second submit handler for dates. A Date step exists only with its grimoire's day. | 35 |
| **Total** | | **182** |

See the [grimoire panel](../apps/web/src/client/features/grimoires/grimoire-side-panel.tsx), [shared settings](../apps/web/src/client/features/passages/passage-settings.tsx), [Zotero editor](../apps/web/src/client/features/zotero/zotero-references.tsx) and [Quick Add form](../apps/web/src/client/features/quick-add/quick-add.tsx).

The second-pass build and full test run passed, including 1,680 UI integration tests and 792 built-site tests. Changed files passed lint. Repository-wide ESLint reported 29 existing violations in four untouched tests.

| Third-pass change | What disappeared | Net lines removed |
| --- | --- | ---: |
| Passage writes and Undo/Redo | A second full passage read after writes and duplicate inverse preparation. The write returns the affected rows and captures the prior state needed for Undo. Local changes and moves between Passages share one history action. | 49 |
| Essay store | Separate reads to load nodes and citations for the editors and export. Outline edits and paragraph saves share one lock and ordered node read. | 21 |
| Zotero sync | Two updates that independently published the result and counted handled changes. Sync completion shares the owner check, lock and cache expiry. Remote writes still run in order and stop on the first failure. | 31 |
| Activity Log | Repeated time and metric cells, hit descriptions and mobile metric labels. Replay and database reads are untouched in this pass. | 13 |
| **Total** | | **114** |

See the [Passage write](../apps/web/src/server/writes/passages/spell-store.ts), [Undo/Redo action](../apps/web/src/client/features/passages/passage-changes.ts), [Essay store](../apps/web/src/server/writes/essays/essay-store.ts), [Zotero sync store](../apps/web/src/server/writes/zotero/zotero-passage-store.ts) and [Activity Log rows](https://github.com/axolotl-logic-io/drudgery-downfall/blob/48b3ef05bb6e6bbc7d9db8d68099f6f7507f9b2e/apps/web/src/components/health/activity-log-day.tsx).

Two third-pass experiments were discarded. A shared Essay and Passage gesture hook added 48 lines before file extraction. A shared Undo button added 14 lines once each caller's focus behavior was accounted for. Both results include their changes to callers.

Production builds of the baseline and working source used the same lockfile. The table counts the shared runtime and the distinct JavaScript chunks in each Next.js route manifest, including fallback entries. Each chunk was compressed separately with gzip. These are build artifact sizes. Actual transfer depends on the view and browser cache.

| Route | Baseline gzip bytes | Current gzip bytes | Bytes removed |
| --- | ---: | ---: | ---: |
| Home | 400,637 | 396,985 | 3,652 |
| Grimoire workspace | 485,081 | 480,383 | 4,698 |
| Activity Log | 368,189 | 364,567 | 3,622 |

### Third-pass behavior checks

`mise run build` and `mise run test` passed. The test run included 1,680 UI integration tests, 406 acceptance tests and 386 system tests. `mise run lint` passed after fixing the existing spacing and title capitalization violations in four affected tests. The production source count excludes test edits.

| Workflow | Behavior covered | Existing tests |
| --- | --- | --- |
| Add and edit spells | Quick Add from other pages, add a checked task, retain the prophecy draft through a refusal, then return focus after saving. | [Quick Add browser](../apps/web/test/integration/quick-add/quick-add.browser.test.tsx), [Quick Add server](../apps/web/test/integration/passages/quick-add.server.test.ts), [Home prophecy acceptance](../apps/web/test/acceptance/home-add-date.spec.ts) |
| Undo and Redo | Preserve another member's later changes, restore saved positions after moves between grimoires, and hand off Undo to the destination Passage. | [Task Undo server](../apps/web/test/integration/passages/task-undo.server.test.ts), [Passage moves server](../apps/web/test/integration/passages/passage-moves.server.test.ts), [Prophecy moves browser](../apps/web/test/integration/components/date-move.browser.test.tsx) |
| Essay outline and paragraphs | Keep reachable outline nodes, refuse stale saves, keep citations with their split or joined text, and export the saved Essay. | [Outline server](../apps/web/test/integration/essays/essay-outline.server.test.ts), [Paragraph editor server](../apps/web/test/integration/essays/paragraph-editor.server.test.ts), [Essay system](../apps/web/test/system/essays.spec.ts) |
| Zotero sync | Keep owner-only sync, preserve unrelated tags and concurrent notes, and distinguish sent changes from changes still waiting after a partial failure. | [Zotero collections server](../apps/web/test/integration/zotero/zotero-passages.server.test.ts), [Zotero notes server](../apps/web/test/integration/zotero/zotero-notes.server.test.ts) |
| Activity Log | Keep today's damage at stake visible and record midnight attacks on the correct day. | [Damage day acceptance](https://github.com/axolotl-logic-io/drudgery-downfall/blob/48b3ef05bb6e6bbc7d9db8d68099f6f7507f9b2e/apps/web/test/acceptance/today-damage-day.spec.ts) |

### Remaining budget

| Source under apps/web/src | Current lines | Proposed ceiling | Remaining cut |
| --- | ---: | ---: | ---: |
| components | 28,242 | 7,200 | 21,042 |
| app, including globals.css | 3,958 | 1,200 | 2,758 |
| ui and themes | 4,446 | 2,400 | 2,046 |
| lists and grimoires | 5,874 | 1,800 | 4,074 |
| zotero and essays | 6,863 | 2,750 | 4,113 |
| health, fights, streaks and experience | 4,910 | 1,900 | 3,010 |
| All remaining source | 7,157 | 2,750 | 4,407 |
| **Total** | **61,450** | **20,000** | **41,450** |

The confirmed cuts cover 1.4% of the required 42,022 lines. The components directory would need a 74.5% reduction from its current size to meet its ceiling. Its shared UI alone uses 5,113 lines. Elsewhere, existing product copy, appearance definitions and database declarations use 5,662 lines combined. The proposed ceilings have no measured replacements that establish feature parity at their target sizes.

The next experiments with potential to change that budget start from whole workflows. The sizes below bound what each isolated experiment can affect. Each candidate must count its adapters, caller edits and preserved domain rules before it contributes a savings estimate.

| Workflow | Measured starting footprint | Replacement and first proof |
| --- | ---: | --- |
| Essay paragraph editing | 1,097 in `paragraph-editor.tsx`, `paragraph-dom.ts` and `paragraph-field.tsx` | Prototype a library-backed editing surface for one paragraph. The DOM and field files account for 302 lines. The editor also coordinates navigation, conflicts and citation sheets. Keep citations in the stored format. Edit, split, reload and export the same paragraph before counting what the schema and bindings leave behind. |
| Passage row editing and reordering | 1,373 in `editable-list.tsx` and `reorderable-list.tsx` | Evaluate replacing the custom placement and interaction handlers with an accessible reorder primitive. Count the custom tile placement and save queue that survive. Require the same-turn pointer release check and focus after save. |
| Activity replay and fact loading | 2,704 in `health.ts` and `health-store.ts` | Replay a common recorded history through the existing and replacement readers. Investigate whether the ordered fact reader can replace repeated projections while keeping time-zone boundaries, memberships and fight transitions. Compare query counts for a shared case before changing the loader. |
| Zotero protocol and synchronization | 2,865 in `zotero-api.ts`, `zotero-sync.ts` and `zotero-list-store.ts` | Measure a protocol adapter against the reference writes and the current OAuth and pagination paths. Keep reconciliation for edits made during sync and replay a fixture with a partial remote failure before expanding. |

The four measured footprints add up to 8,039 lines. Even under the theoretical assumption that their replacements took zero lines, a further 33,411 lines would still have to come from other source. The 20,000-line target therefore needs a design for the rest of the app as well, including the shared page patterns, view state and supporting stores. The current verified source total is 61,450. An achievable lower total with feature parity remains unmeasured.

## Edge cases a design change can remove

Start with the condition that makes a recovery path necessary. For each candidate below, the worker must name the observable promise, the design decision that creates the awkward state, and the code that can disappear if the new design rules it out. Run the same behavior checks before and after. Measure all callers and adapters. These opportunities overlap the budgets above and earn savings only once.

### Grimoire panel ownership

The second pass gives the header and panel a shared React provider at the root layout. The active header registers its host through a callback ref. The panel renders an inline control while the header hydrates, then uses its portal. A cached header's cleanup clears only its own host. React now owns the attachment and the app no longer infers which header is active by watching the document. [Header control](../apps/web/src/client/features/site/header-panel-control.tsx) and [grimoire panel](../apps/web/src/client/features/grimoires/grimoire-side-panel.tsx)

### Quick Add load outcomes

A successful load carries the choices and default grimoire. A failed load carries a message. The dialog keeps either outcome through its closing animation. Closing the site panel while a request is pending still prevents Quick Add from opening and preserves focus. The Date step has a grimoire day when it opens, so both steps can submit through one form handler. The form still restores refused text only if the user has left the new draft empty. [Quick Add](../apps/web/src/client/features/quick-add/quick-add.tsx)

### Date operation prerequisites

The first pass gives each Add, Edit or Move operation its source Passage and the grimoire day its calendar needs. Move uses the destination's day and retains the source grimoire's date formatting for the save notice. A Passage removed during a save remains a server refusal, since the open form cannot guarantee the destination still exists. [Date dialogs](../apps/web/src/client/features/passages/date-dialogs.tsx) and [Passage page items](../apps/web/src/client/features/passages/editable-passage.tsx)

### Undo uses the rows a write changed

The write captures the previous values required for reversal and returns the row it saved. It can name the new task and the parts of a split directly. This removes the need to infer which rows were added by comparing two Passage snapshots. The action's result also keeps its request address with its Undo or Redo token, so the UI can send the reversal to the address that belongs to that result. Undo still checks saved values before reversing to preserve later edits. [Passage write](../apps/web/src/server/writes/passages/spell-store.ts), [Undo/Redo store](../apps/web/src/server/writes/passages/passage-undo.ts) and [Undo/Redo action](../apps/web/src/client/features/passages/passage-changes.ts)

### Commit a drag from the gesture that ended

The reorder component mirrors the dragged spell and row target in React state and mutable refs. Pointer-up can arrive before React paints the preceding move. Tile placement already uses the final pointer coordinates during drop. The avoidable dependency is requiring a render or two synchronized copies of the target to decide what to save. [Reorderable list](../apps/web/src/client/shared/ui/placement.tsx)

In pilot B, try one gesture owner that supplies the source and final destination to the save operation. Let rendered highlights describe the gesture. Compare the final-event approach with the package pilot on the same quick move/release sequence. Preserve row insertion, dropping outside the list, tile edges and cancellation. Keyboard placement must also supply a final destination. Verify exactly one save, the persisted order, the screen-reader announcement and focus after the handle is enabled again. Focus recovery after moving a DOM node serves a separate accessibility requirement.

### Keep edge cases that originate outside the app

A second grimoire member can edit during Zotero sync. A writer can submit a stale paragraph draft carrying a citation already split into another paragraph. A sign-in link can expire after its page opens. A cleaner client state model cannot prevent any of these events. Retain server-side reconciliation, ownership checks or expiry checks even if the user interface predicts success. Likewise, allowing braces in account names would change an explicit signup rule, even if rite placeholder expansion could safely handle them. Flag such proposals for a product decision outside this feature-preserving plan. [Zotero sync](../apps/web/src/server/writes/zotero/zotero-sync.ts), [Essay store](../apps/web/src/server/writes/essays/essay-store.ts), [sign-in link action](../apps/web/src/actions/accounts/continue-sign-in.ts) and [account use cases](../apps/web/use-cases/accounts.md)

## Second wave

1. **Consolidate passage changes.** Follow the same edit from a Passage page and a pinned passage. Start in components/editable-passage.tsx (610), components/list-changes.ts (400), components/ui/editable-list.tsx (784), lists/list-item-store.ts (916) and lists/list-undo.ts (712). Map each operation to validation, permission, optimistic feedback, transaction and inverse. Give identical operations one implementation. Preserve the editable list's save queue and handle stale undo versions, redo, cross-scroll moves, task splitting and restored order. Use existing useQuestAction for matching grimoire mutations. Preserve native submission before hydration and keep the draft when a passage settings save fails.
2. **Simplify Essay editing.** Start in components/essay/paragraph-editor.tsx (795), paragraph-dom.ts, paragraph-field.tsx and essays/essay-store.ts (1,151). Separate browser selection and document editing from paragraph persistence. Trial ProseMirror on a single paragraph with inline citations. Retain the stored representation and prove a round trip through edit, reload and export before expanding. Count schema, selection mapping, clipboard, serialization and React bindings. Keep the current editor if the replacement grows that footprint. Verify split, move, competing edits, context, sprint words and exported citations with the paragraph integration tests and Essay use cases. [ProseMirror guide](https://prosemirror.net/docs/guide/)
3. **Simplify Zotero sync.** Start with zotero-list-store.ts (1,659), zotero-api.ts (791) and zotero-sync.ts (460). Trace one checkmark and one reference note through begin, send and finish. Share the decision for retaining local edits made during sync wherever the two paths actually agree. Keep separate rules for note deletion and tag updates. Keep network calls outside transactions, preserve unrelated tags, retries, custom order, buried references, owner-only sync and recovery after partial success. Run server tests with edits during sync and failure after the first successful remote write.
4. **Consolidate views and routes.** Work one family at a time through Overview, Home, the Timer and grimoire settings. Identify callers that repeat layout, status or action wiring and migrate them to existing PageFrame, PageWorkspace, NoticeSlot and dialog primitives. With Timer, keep the schedule as the shared calculation and let each surface supply the controls it actually offers. Verify public timer links, sounds, sprint words, phone layout and every appearance. Preserve direct navigation, streamed 404 handling, cached-page navigation, hydration and keyboard focus. Reuse Radix or Base UI already in the manifest where their primitive removes local behavior.
5. **Review tables, rules and remaining stores.** Inventory repeated Drizzle projections and transaction bodies in lists, grimoires and the remaining domain modules. Start with two real callers of an identical decision. Hide the shared decision behind one domain operation, leaving the transaction, authorization and post-commit cache expiry observable in integration tests. Use Zod-inferred types where an existing boundary schema and a hand-maintained type agree. Preserve database constraints, old rows, private grimoire visibility and cache invalidation for every affected account. Review theme declarations and copy for genuine repeated rules or messages only. Keep theme tokens and section copy exports. Budget fixed content explicitly if it cannot shrink.
6. **Reconcile the remaining gap.** After each family, replace its proposed savings with measured savings. For every untouched family, name a concrete replacement, its current line footprint and expected residual lines for callers, adapters and domain rules. Sum only disjoint footprints. If measured savings plus remaining supported opportunities fall short of 42,022, give the reviewer the achievable total, gap and specific architectural decisions needed. Avoid assigning the difference to a final cleanup ticket.

## Swarm handoff and acceptance

Before dispatch, the coordinator maps every slug in the [web use cases](../apps/web/use-cases/README.md) to its current primary test and marks affected ones for each packet. Include enabled and disabled settings, grimoire owner, member and outsider, previous saved data, permission refusals and interrupted writes where applicable. Capture the baseline results. If a primary test misses a specific behavior the change could break, add a focused test and demonstrate it catches the regression.

Give each worker this instruction: “Read the linked use cases and project practices. Trace the current path. List the files you own and the behavior callers rely on. Replace one repeated decision. Migrate all callers in scope. Delete the superseded path. Run the relevant tests. Return the base and head commits, file list, net lines across all affected paths, tests and results, dependency and bundle changes, and remaining risks.” Workers coordinate shared file changes through the coordinator. Split broad second-wave families into one behavior per packet before assignment.

For a follow-up architecture trial, give each worker a whole workflow. Start with Passage edits and reversals, Essay paragraph editing, or Zotero sync completion. Give the worker the callers, domain boundary and tests for that workflow. Ask for one working replacement and a ledger of decisions it removes, including failures that the replacement makes impossible. Judge the result by the remaining code across the whole workflow and the use cases it passes. A candidate that clears those checks gives the coordinator a basis for estimating savings from the next family.

For a model comparison, give both workers the same Passage edit and reversal brief, starting commit and passing baseline. Follow a spell edit from the Passage page and the pinned passage through Undo and Redo. Try describing the fields a change writes and the expected values for reversing it once, so the forward and reversal paths can share that decision. Keep existing saved Undo records readable and keep a different member's later edits intact. Start with the [Passage use cases](../apps/web/use-cases/passages.md), the [prophecy reversal tests](../apps/web/test/integration/passages/date-passages.server.test.ts) and the [task reversal tests](../apps/web/test/integration/passages/task-undo.server.test.ts). Compare the formatted replacements and test results across all affected files before assigning more workflows.

The pilot review decides whether to expand. For each successful pilot, identify the next named callers and estimate their residual implementation individually. Use the actual pilot cost for common code once. Publish the projected total and uncertainty. If the favorable case still exceeds 20,000, return the plan for architectural review before commissioning the full swarm. For a losing pilot, retain the test evidence and close the experiment.

For each merged wave, run the applicable web repository, UI integration, server, system and acceptance lanes. For schema changes include the migration-upgrade lane. Use the checkout's prescribed database. Before acceptance run the repository gates from the root:

```sh
mise run lint
mise run build
mise run test
```

Follow the [project practices](project-practices.md) and [test practices](project-practices-tests.md) for gate failures and use-case coverage. For interaction or dependency changes compare the affected built routes for accessibility, layout at 320 px, initial JavaScript and performance against baseline. Investigate regressions before accepting the change. Final acceptance requires at most 20,000 reconciled source lines on the integrated commit, passing gates, and a use-case ledger with evidence for all affected behaviors. Preserve readable formatting, useful comments and type safety. Moving code into data, generated files or another first-party package does not meet the target.
