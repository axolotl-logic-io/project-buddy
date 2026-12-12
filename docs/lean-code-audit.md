# Lean code audit

This catalog applies 16 proposed review rules to the working tree based on `48b3ef05b`, including its uncommitted changes. Use the named symbols to find each case as line numbers move. A finding describes an opportunity for review. Approval of a rule or a change is a separate decision.

## Rule index

| Rule | Review question |
| --- | --- |
| 1 | Which representation owns this fact? |
| 2 | Can the type express a combination the operation cannot handle? |
| 3 | Which boundary enforces the invariant for every writer? |
| 4 | How many callers interpret the same external or stored format? |
| 5 | Which module already has the information to make the decision? |
| 6 | Could the contract give an ordinary edge case a useful result? |
| 7 | Who owns resource cleanup after success, failure, and cancellation? |
| 8 | How long do the inputs to a repeated computation stay stable? |
| 9 | What is the narrowest operation that answers the question? |
| 10 | What decision does the abstraction hide from its callers? |
| 11 | Can an intermediate layer forward a cohesive object intact? |
| 12 | Do preview and persistence apply the same domain decision? |
| 13 | Does an asynchronous completion still belong to the current operation or visit? |
| 14 | Do entry points that promise the same outcome share the operation through completion? |
| 15 | Can shared platform mechanics preserve each caller's policy? |
| 16 | After an approved retirement, which exclusively dependent paths remain? |

## Measured opportunity

**Pass the citation editor through the paragraph draft (rule 11).** `ParagraphDraft` enumerates citation fields that `useParagraphDraft` receives from `useParagraphCitations` and returns to `ParagraphEditor`. The temporary prototype kept the field reference and save dependencies available to the draft and passed one citation editor object to the view. It removed 26 formatted production lines, passed type-checking, and passed 15 focused browser tests. Review whether the extra methods exposed to the view are appropriate before applying it. [Paragraph editor](../apps/web/src/components/essay/paragraph-editor.tsx)

## Stored citation format

**Decode a citation identifier in one place (rule 4).** Export, paragraph display, and the save transaction each strip the two marker delimiters and lowercase the identifier. Keep that conversion beside the marker representation and use it for already-recognized markers. Preserve the literal marker where the editor needs it for the caret, and exercise uppercase identifiers, missing references, and round-trip export. This is a design finding with no measured line budget. [Export](../apps/web/src/essays/essay-export.ts) · [Paragraph display](../apps/web/src/essays/paragraph.ts) · [Save transaction](../apps/web/src/essays/essay-store.ts)

**Represent paragraph placement explicitly (rules 2 and 3).** `ParagraphTarget` permits both `after` and `inside` for the same new paragraph. The URL parser rejects that combination, the write schema accepts it, and the store checks again. Parse external requests into one of three valid insertion choices: append at the root, insert after a node, or append inside a topic. Keep existence and topic checks in the locked transaction and preserve the current response for an invalid destination. Verify through both a URL and a direct save request. [Paragraph target and write schema](../apps/web/src/essays/paragraph.ts) · [Insertion](../apps/web/src/essays/essay-store.ts)

## Small local changes

**Pass fight actions as one value (rule 11).** `FightCardContents` takes apart the object returned by `useSoloFightActions` and forwards five members to `FightCardActions`. Use an actions prop and keep the child’s narrow type if it should only see those five members. Verify Flee, Undo, focus, and the difference between the Home card and the quest panel. [Fight card](../apps/web/src/components/fight-card.tsx)

**Remove the unused response decision (rule 9).** `persist` checks `response.ok` after saving the appearance choice, but its failure branch contains only a comment. Await the fetch directly and document best-effort persistence at the call. Preserve the ordering of rapid saves, the Cookie Store fallback, and the locally applied choice after a failed request. [Appearance persistence](../apps/web/src/themes/choose-theme.ts)

## Other findings from the rule audit

| Rule | Finding | What to verify before changing it |
| --- | --- | --- |
| 3 | Inviting an existing account checks membership under a quest lock. Accepting an invitation deletes the invitation and inserts membership on a different lock path. A concurrent re-invite could leave a member with a pending invitation. [Membership writes](../apps/web/src/quests/membership-store.ts) | Coordinate the two transactions and inspect the final membership and invitation rows. The race is a source-level hypothesis. |
| 1 | The pinned Essay summary counts the outline's words. Essay tools derives the current count from recorded changes. Both represent the glossary's count of words in the paragraphs. [Outline summary](../apps/web/src/essays/outline.ts) · [Word-change store](../apps/web/src/essays/essay-word-store.ts) · [Essay glossary](ESSAY-GLOSSARY.md#word-count) | Compare both counts after a split, join, removal and restore. Keep daily totals. Measure any extra read before choosing one source. |
| 10 | Both branches of `fightHref` return Home. The label still depends on which fight is in progress. [Fight links](../apps/web/src/fights/fight-view.ts) | Inline the Home address and check both labels and destinations. |
| 5 | Badlands and the quest Fight card each decide when zero health prevents joining a fight. The Fight card also checks participation, quest status and the user's existing fight. [Badlands](../apps/web/src/fights/badlands.ts) · [Fight card view](../apps/web/src/fights/fight-view.ts) | Check those combinations before sharing the zero-health decision. Savings are unmeasured. |

## Coverage and limits

Five rule scouts returned reports covering Essay editing, Essay storage and export, fights and health, membership and accounts, and streaks and timers. Seven other assignments received an orchestration error. Their areas included scroll writes, Zotero, navigation, shared UI, infrastructure, tests and Kindle tooling. Earlier feature audits and local spot checks cover parts of those areas. They do not establish full rule coverage.

The four imprint changes selected separately for implementation concern standalone cadence writes, period marks, Undo requests and Quick Add. Track their savings against their shared baseline. The 26-line citation prototype is the only measured opportunity in this catalog. The other entries have no combined savings estimate.
