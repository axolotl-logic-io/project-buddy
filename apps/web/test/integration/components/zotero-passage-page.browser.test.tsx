// A Zotero Collection list's page in the browser, as use-cases/zotero.md
// describes it: read-only Works Cited entries with their italics, a search
// and the Filter menu,
// shared checkmarks that wait for the owner's Sync, an order of the quest's
// own, buried references, and why the collection can't be reached. What each mark and sync saves is the server tests'
// (test/integration/zotero/zotero-lists.server.test.ts).

import { GRIMOIRE_ID, zoteroPassagePageFixture } from "../../../stories/fixtures/components/zotero-passage-page.fixture.tsx";
import type { JSX } from "react";
import { afterEach, describe, expect, test, vi } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import {
  changeZoteroReferenceAction,
  saveZoteroNoteAction,
  saveZoteroPassageSettingsAction,
  syncZoteroPassageAction,
} from "@/actions/zotero/zotero-actions.ts";
import { ZoteroPassagePage } from "@/client/features/zotero/zotero-passage-page.tsx";
import type {
  ZoteroPassage,
  ZoteroReference,
} from "@/shared/contracts/zotero/zotero-passage.ts";
import { PASSAGE_ID } from "@/shared/domain/passages/passage.ts";
import { plainText } from "@/shared/domain/zotero/works-cited.ts";
import { PASSAGES_COPY } from "@/shared/presentation/copy/passages.ts";
import { REORDER_COPY } from "@/shared/presentation/copy/reorder.ts";
import { ZOTERO_COPY } from "@/shared/presentation/copy/zotero.ts";
import { holdAction } from "../../support/hold-action-test-kit.ts";
import {
  boxOfNow,
  LAPTOP_VIEWPORT,
  NARROWEST_VIEWPORT,
  settled,
  setViewport,
} from "../../support/stable/browser.ts";
import { named } from "../../support/stable/named.ts";
import {
  note,
  reference,
} from "../../support/zotero/reference-test-kit.ts";

const COPY: typeof ZOTERO_COPY.list = ZOTERO_COPY.list;

const PASSAGE = PASSAGE_ID.parse(crypto.randomUUID());
const REORDER_HANDLE = /^Reorder/u;
// The reorder tests' references in Works Cited order, with Carroll moved
// up, and with Austen moved down.
const WORKS_CITED_ORDER = /Austen.*Brontë.*Carroll/su;
const CARROLL_FIRST = /Carroll.*Austen.*Brontë/su;
const AUSTEN_SECOND = /Brontë.*Austen.*Carroll/su;
const CARROLL_SECOND = /Austen.*Carroll.*Brontë/su;
// The bury tests' list with Brontë buried.
const AUSTEN_THEN_CARROLL = /Austen.*Carroll/su;
const AUSTEN_TEXT = /Austen/u;
const BRONTE = /Brontë/u;
// The filter tests' unchecked references, in order.
const UNCHECKED = /Carroll.*Dickens/su;

// Austen is checked in Zotero; Baldwin waits to be checked.
const AUSTEN = reference("Austen, Jane", "Emma", { checked: true });
const BALDWIN = reference("Baldwin, James", "Giovanni's Room", {
  pending: true,
});

function zoteroPassage(more: Partial<ZoteroPassage> = {}): ZoteroPassage {
  return {
    list: {
      id: PASSAGE,
      name: "Reading",
      type: "zotero-collection",
      position: 2,
      version: 1,
    },
    collectionName: "Reading",
    checkmarkTag: "read",
    markable: true,
    checkmarksShown: true,
    syncedAt: new Date("2026-11-20T09:00:00Z"),
    unavailable: undefined,
    lastSync: {
      kind: "synced",
      at: "2026-11-20T09:00:00Z",
      sent: 0,
      notesSent: 0,
      skipped: [],
      waiting: 0,
    },
    references: [AUSTEN, BALDWIN],
    pending: 1,
    ...more,
  };
}

async function renderPage(
  zotero: ZoteroPassage,
  owner: boolean,
): Promise<void> {
  await render(
    zoteroPassagePageFixture({ zotero, owner }),
  );
}

function checkmark(of: ZoteroReference): ReturnType<typeof page.getByRole> {
  return page.getByRole(...named("checkbox", COPY.check(plainText(of.entry))));
}

// Austen has a note from Zotero; Baldwin, one waiting to sync and one with
// formatting from Zotero.
const NOTED: readonly ZoteroReference[] = [
  { ...AUSTEN, notes: [note("Box Hill scene.", { author: "Autumn" })] },
  {
    ...BALDWIN,
    notes: [
      note("Pair with Beloved.", { author: "Rowan", waiting: true }),
      note("A table from Zotero.", { editable: false }),
    ],
  },
];

describe("Zotero Collection list page", () => {
  afterEach(() => {
    vi.mocked(changeZoteroReferenceAction).mockReset();
    vi.mocked(saveZoteroPassageSettingsAction).mockReset();
    vi.mocked(saveZoteroNoteAction).mockReset();
    vi.mocked(syncZoteroPassageAction).mockReset();
  });

  describe("Zotero Collection list page", () => {
    test("shows Works Cited entries and offers search and settings", {
      tags: ["discoverability"],
    }, async () => {
      vi.mocked(saveZoteroPassageSettingsAction).mockResolvedValue({
        saved: PASSAGES_COPY.saved,
      });
      await renderPage(zoteroPassage(), true);
      const references = page.getByRole(...named("list", "Reading"));

      await expect.element(references.getByRole("listitem")).toHaveLength(2);
      await expect
        .element(references.getByText("Emma", { exact: true }))
        .toHaveProperty("tagName", "I");
      await expect
        .element(
          page.getByRole(
            ...named("link", COPY.openInZoteroFor(plainText(AUSTEN.entry))),
          ),
        )
        .toHaveAttribute("href", AUSTEN.href);
      await expect.element(page.getByText(COPY.count(2))).toBeVisible();

      await userEvent.fill(page.getByRole("searchbox"), "giovanni");

      await expect.element(references.getByRole("listitem")).toHaveLength(1);

      await userEvent.fill(page.getByRole("searchbox"), "Beloved");

      await expect
        .element(page.getByText(COPY.noMatch("Beloved")))
        .toBeVisible();

      const gear = page.getByRole(...named("button", PASSAGES_COPY.settings));
      await userEvent.click(gear);
      const dialog = page.getByRole(...named("dialog", PASSAGES_COPY.settings));
      await userEvent.click(
        dialog.getByRole(...named("button", PASSAGES_COPY.save)),
      );

      await expect.element(dialog).not.toBeInTheDocument();
      await expect.element(gear).toHaveFocus();
      await expect
        .element(page.getByText(PASSAGES_COPY.saved))
        .toBeInTheDocument();
    });

    test("the owner syncs from the page, which counts the waiting changes", async () => {
      vi.mocked(syncZoteroPassageAction).mockResolvedValue({
        ok: false,
        message: ZOTERO_COPY.problems["zotero-unavailable"],
      });
      await renderPage(zoteroPassage(), true);

      await expect
        .element(page.getByText(COPY.pending({ marks: 1, notes: 0 })))
        .toBeVisible();
      await expect.element(page.getByText(COPY.waiting)).toBeVisible();

      await userEvent.click(page.getByRole(...named("button", COPY.sync)));

      expect(syncZoteroPassageAction).toHaveBeenCalledWith(
        GRIMOIRE_ID,
        PASSAGE,
      );
      await expect
        .element(page.getByText(ZOTERO_COPY.problems["zotero-unavailable"]))
        .toBeVisible();
    });

    test("a quest member marks a reference but can't sync or change settings", async () => {
      vi.mocked(changeZoteroReferenceAction).mockResolvedValue({ ok: true });
      await renderPage(zoteroPassage(), false);

      await expect
        .element(page.getByRole(...named("button", COPY.sync)))
        .not.toBeInTheDocument();
      await expect
        .element(page.getByRole(...named("button", PASSAGES_COPY.settings)))
        .not.toBeInTheDocument();
      await expect.element(checkmark(AUSTEN)).toBeChecked();
      await expect.element(checkmark(BALDWIN)).toBeChecked();

      await userEvent.click(checkmark(AUSTEN));

      expect(changeZoteroReferenceAction).toHaveBeenCalledWith(
        GRIMOIRE_ID,
        PASSAGE,
        {
          kind: "mark",
          id: AUSTEN.id,
          checked: false,
        },
      );
    });

    test("a failed mark shows why", {
      tags: ["feedback-recovery"],
    }, async () => {
      vi.mocked(changeZoteroReferenceAction).mockResolvedValue({
        ok: false,
        message: ZOTERO_COPY.list.marksClosed,
      });
      await renderPage(zoteroPassage(), false);
      await userEvent.click(checkmark(AUSTEN));

      await expect
        .element(page.getByRole("alert"))
        .toHaveTextContent(ZOTERO_COPY.list.marksClosed);
    });

    test("while access has ended, checkmarks show but can't change, and the owner can connect again", async () => {
      await renderPage(
        zoteroPassage({ markable: false, unavailable: "access-ended" }),
        true,
      );

      await expect
        .element(
          page.getByText(ZOTERO_COPY.unavailable["access-ended"], {
            exact: false,
          }),
        )
        .toBeVisible();
      await expect.element(checkmark(AUSTEN)).toBeDisabled();
      await expect.element(checkmark(BALDWIN)).toBeChecked();
      await expect
        .element(page.getByRole(...named("button", ZOTERO_COPY.setup.connect)))
        .toBeVisible();
      await expect.element(page.getByRole("searchbox")).toBeEnabled();
    });

    test("after a new checkmark tag, checkmarks wait for a sync", {
      tags: ["discoverability"],
    }, async () => {
      await renderPage(
        zoteroPassage({ markable: false, checkmarksShown: false, pending: 0 }),
        true,
      );

      await expect.element(page.getByText(COPY.newTag)).toBeVisible();
      await expect.element(page.getByRole("checkbox")).not.toBeInTheDocument();
    });

    test("a failed sync says what Zotero confirmed and what still waits", {
      tags: ["feedback-recovery"],
    }, async () => {
      await renderPage(
        zoteroPassage({
          lastSync: {
            kind: "failed",
            at: "2026-11-20T09:05:00Z",
            problem: "zotero-unavailable",
            sent: 1,
            notesSent: 0,
            skipped: [],
            waiting: 1,
          },
        }),
        true,
      );

      await expect
        .element(
          page.getByText(
            `${COPY.failed({ sent: 1, notesSent: 0, waiting: 1 })} ${ZOTERO_COPY.problems["zotero-unavailable"]}`,
          ),
        )
        .toBeVisible();
    });
  });

  describe("use_case_note_zotero_reference: notes beside references", () => {
    const Notes = ZOTERO_COPY.notes;
    const austen = plainText(AUSTEN.entry);
    const baldwin = plainText(BALDWIN.entry);

    test("each note sits beside its entry, keyed by a numeral, with who wrote it", {
      tags: ["discoverability"],
    }, async () => {
      await renderPage(zoteroPassage({ references: NOTED }), false);

      await expect.element(page.getByText("Box Hill scene.")).toBeVisible();

      await Promise.all(
        ["i", "ii", "iii"].map(async (numeral) => {
          await expect
            .element(page.getByText(Notes.key(numeral), { exact: true }))
            .toBeInTheDocument();
        }),
      );

      await expect.element(page.getByText("Autumn")).toBeVisible();
      await expect.element(page.getByText("Rowan")).toBeVisible();
      await expect
        .element(page.getByText(Notes.waiting, { exact: true }))
        .toBeVisible();
      await expect
        .element(page.getByText(Notes.inZotero, { exact: true }))
        .toHaveLength(2);
      // A note with formatting is edited in Zotero.
      await expect
        .element(page.getByRole(...named("button", Notes.editFor("ii"))))
        .toBeVisible();
      await expect
        .element(page.getByRole(...named("button", Notes.editFor("iii"))))
        .not.toBeInTheDocument();
    });

    test("anyone in the quest adds a note, which waits for the owner's Sync", async () => {
      expect.hasAssertions();

      vi.mocked(saveZoteroNoteAction).mockResolvedValue({ ok: true });
      await renderPage(zoteroPassage({ references: NOTED }), false);
      await page.getByRole(...named("button", Notes.addFor(austen))).click();
      const field = page.getByRole(...named("textbox", Notes.field(austen)));

      await expect.element(field).toHaveFocus();
      await expect
        .element(page.getByRole(...named("button", Notes.save)))
        .toBeDisabled();

      await field.fill("Quote the introduction.");
      await page.getByRole(...named("button", Notes.save)).click();

      expect(saveZoteroNoteAction).toHaveBeenCalledWith(
        {
          questId: GRIMOIRE_ID,
          listId: PASSAGE,
          referenceId: AUSTEN.id,
          noteId: undefined,
        },
        "Quote the introduction.",
      );
      await expect.element(field).not.toBeInTheDocument();
    });

    test("opens the note's text on Edit and explains a refused save", {
      tags: ["feedback-recovery"],
    }, async () => {
      vi.mocked(saveZoteroNoteAction).mockResolvedValue({
        ok: false,
        message: Notes.problem,
      });
      await renderPage(zoteroPassage({ references: NOTED }), false);
      await page.getByRole(...named("button", Notes.editFor("ii"))).click();
      const field = page.getByRole(...named("textbox", Notes.field(baldwin)));

      await expect.element(field).toHaveValue("Pair with Beloved.");

      await field.fill("Pair with Beloved, chapter 3.");
      await page.getByRole(...named("button", Notes.save)).click();

      expect(saveZoteroNoteAction).toHaveBeenCalledWith(
        expect.objectContaining({ noteId: NOTED[1]?.notes[0]?.id }),
        "Pair with Beloved, chapter 3.",
      );
      await expect
        .element(page.getByRole("alert").filter({ hasText: Notes.problem }))
        .toBeVisible();
      await expect.element(field).toBeVisible();

      await page.getByRole(...named("button", Notes.cancel)).click();

      await expect.element(field).not.toBeInTheDocument();
    });

    test("while the collection can't be reached, notes show but can't change", async () => {
      await renderPage(
        zoteroPassage({
          references: NOTED,
          markable: false,
          unavailable: "access-ended",
        }),
        true,
      );

      await expect.element(page.getByText("Box Hill scene.")).toBeVisible();
      await expect
        .element(page.getByRole(...named("button", Notes.addFor(austen))))
        .not.toBeInTheDocument();
      await expect
        .element(page.getByRole(...named("button", Notes.editFor("i"))))
        .not.toBeInTheDocument();
    });
  });

  describe("use_case_reorder_zotero_references: the list's own order", () => {
    const austen = reference("Austen, Jane", "Emma");
    const bronte = reference("Brontë, Charlotte", "Jane Eyre");
    const carroll = reference(
      "Carroll, Lewis",
      "Alice's Adventures in Wonderland",
    );
    const worksCited = [austen, bronte, carroll];
    const references = page.getByRole(...named("list", "Reading"));
    const handles = references.getByRole(...named("button", REORDER_HANDLE));

    function shown(order: readonly ZoteroReference[]): JSX.Element {
      return (
        <ZoteroPassagePage
          questId={GRIMOIRE_ID}
          quest="Thesis"
          back={`/grimoires/${GRIMOIRE_ID}`}
          zotero={zoteroPassage({ references: order, pending: 0 })}
          owner={false}
        />
      );
    }

    function handleOf(of: ZoteroReference): ReturnType<typeof page.getByRole> {
      return page.getByRole(
        ...named("button", REORDER_COPY.reorder(plainText(of.entry))),
      );
    }

    test("dragging a handle above another reference moves it there", {
      tags: ["visual-pointer"],
    }, async () => {
      const move = holdAction(vi.mocked(changeZoteroReferenceAction));
      const view = await render(shown(worksCited));
      await userEvent.dragAndDrop(
        handleOf(carroll),
        references.getByRole("listitem").filter({ hasText: "Austen" }),
        { targetPosition: { x: 8, y: 2 } },
      );

      await expect(move.called).resolves.toStrictEqual([
        GRIMOIRE_ID,
        PASSAGE,
        { kind: "move", id: carroll.id, before: austen.id },
      ]);
      await expect.element(references).toMatchTextContent(CARROLL_FIRST);

      await view.rerender(shown([carroll, austen, bronte]));
      move.answer({ ok: true });

      await expect
        .element(page.getByText(REORDER_COPY.reordered))
        .toBeInTheDocument();
      await expect.element(references).toMatchTextContent(CARROLL_FIRST);
      await expect.element(handleOf(carroll)).toHaveFocus();
    });

    test("the down arrow moves a reference and leaves focus on its handle", {
      tags: ["keyboard-focus"],
    }, async () => {
      const move = holdAction(vi.mocked(changeZoteroReferenceAction));
      const view = await render(shown(worksCited));
      handleOf(austen).element().focus();
      await userEvent.keyboard("{ArrowDown}");

      await expect(move.called).resolves.toStrictEqual([
        GRIMOIRE_ID,
        PASSAGE,
        { kind: "move", id: austen.id, before: carroll.id },
      ]);
      await expect.element(references).toMatchTextContent(AUSTEN_SECOND);
      await expect.element(handleOf(austen)).toHaveFocus();

      await view.rerender(shown([bronte, austen, carroll]));
      move.answer({ ok: true });

      await expect
        .element(page.getByText(REORDER_COPY.reordered))
        .toBeInTheDocument();
      await expect.element(references).toMatchTextContent(AUSTEN_SECOND);
      await expect.element(handleOf(austen)).toHaveFocus();
    });

    test("a refused move puts the reference back and shows why", {
      tags: ["feedback-recovery"],
    }, async () => {
      const move = holdAction(vi.mocked(changeZoteroReferenceAction));
      await render(shown(worksCited));
      handleOf(carroll).element().focus();
      await userEvent.keyboard("{ArrowUp}");

      await move.called;

      await expect.element(references).toMatchTextContent(CARROLL_SECOND);

      move.answer({ ok: false, message: COPY.referenceGone });

      await expect
        .element(page.getByRole("alert"))
        .toHaveTextContent(COPY.referenceGone);
      await expect.element(references).toMatchTextContent(WORKS_CITED_ORDER);
      await expect.element(handleOf(carroll)).toHaveFocus();
    });

    test("a search hides the handles", async () => {
      await render(shown(worksCited));

      await expect.element(references).toMatchTextContent(WORKS_CITED_ORDER);

      await userEvent.fill(page.getByRole("searchbox"), "Br");

      await expect.element(references.getByRole("listitem")).toHaveLength(1);
      await expect.element(references.getByText("Jane Eyre")).toBeVisible();
      await expect.element(handles).toHaveLength(0);
    });
  });

  describe("use_case_bury_zotero_reference", () => {
    const austen = reference("Austen, Jane", "Emma");
    const bronte = reference("Brontë, Charlotte", "Jane Eyre");
    const carroll = reference(
      "Carroll, Lewis",
      "Alice's Adventures in Wonderland",
    );
    const references = page.getByRole(...named("list", "Reading"));
    const buried = page.getByRole(...named("list", COPY.buried));

    function shown(order: readonly ZoteroReference[]): JSX.Element {
      return (
        <ZoteroPassagePage
          questId={GRIMOIRE_ID}
          quest="Thesis"
          back={`/grimoires/${GRIMOIRE_ID}`}
          zotero={zoteroPassage({ references: order, pending: 0 })}
          owner={false}
        />
      );
    }

    function actionsOf(of: ZoteroReference): ReturnType<typeof page.getByRole> {
      return page.getByRole(
        ...named("button", COPY.actions(plainText(of.entry))),
      );
    }

    test("burying a reference focuses the next reference's actions without scrolling", {
      tags: ["keyboard-focus"],
    }, async () => {
      const bury = holdAction(vi.mocked(changeZoteroReferenceAction));
      const later = Array.from({ length: 24 }, (_, index) =>
        reference("Dickens, Charles", `Volume ${index + 1}`),
      );
      const view = await render(shown([austen, bronte, carroll, ...later]));
      await userEvent.click(actionsOf(bronte));
      const passageBefore = window.scrollY;
      await userEvent.click(page.getByRole(...named("menuitem", COPY.bury)));

      await expect(bury.called).resolves.toStrictEqual([
        GRIMOIRE_ID,
        PASSAGE,
        { kind: "bury", id: bronte.id, buried: true },
      ]);
      await expect
        .element(page.getByText(COPY.count(2 + later.length), { exact: true }))
        .toBeVisible();
      await expect.element(references).toMatchTextContent(AUSTEN_THEN_CARROLL);
      await expect.element(references).not.toMatchTextContent(BRONTE);
      await expect
        .element(page.getByRole(...named("heading", `${COPY.buried} 1`)))
        .toBeVisible();
      await expect.element(buried).toMatchTextContent(BRONTE);
      await expect.element(actionsOf(carroll)).toHaveFocus();
      expect(window.scrollY).toBe(passageBefore);

      await view.rerender(
        shown([austen, { ...bronte, buried: true }, carroll, ...later]),
      );
      bury.answer({ ok: true });

      await expect.element(buried).toMatchTextContent(BRONTE);
      await expect.element(actionsOf(carroll)).toHaveFocus();
      expect(window.scrollY).toBe(passageBefore);
    });

    test("unburying a reference puts it back in its place, without handles under Buried", async () => {
      const bury = holdAction(vi.mocked(changeZoteroReferenceAction));
      const view = await render(
        shown([austen, { ...bronte, buried: true }, carroll]),
      );

      await expect
        .element(buried.getByRole(...named("button", REORDER_HANDLE)))
        .not.toBeInTheDocument();

      await userEvent.click(actionsOf(bronte));
      await userEvent.click(page.getByRole(...named("menuitem", COPY.unbury)));

      await expect(bury.called).resolves.toStrictEqual([
        GRIMOIRE_ID,
        PASSAGE,
        { kind: "bury", id: bronte.id, buried: false },
      ]);
      await expect
        .element(page.getByText("3 references", { exact: true }))
        .toBeVisible();
      await expect.element(references).toMatchTextContent(WORKS_CITED_ORDER);
      await expect.element(buried).not.toBeInTheDocument();

      await view.rerender(shown([austen, bronte, carroll]));
      bury.answer({ ok: true });

      await expect.element(references).toMatchTextContent(WORKS_CITED_ORDER);
      await expect.element(actionsOf(bronte)).toHaveFocus();
    });

    test("a refused burial puts the reference back and shows why", {
      tags: ["feedback-recovery"],
    }, async () => {
      const bury = holdAction(vi.mocked(changeZoteroReferenceAction));
      await render(shown([austen, bronte, carroll]));
      await userEvent.click(actionsOf(austen));
      await userEvent.click(page.getByRole(...named("menuitem", COPY.bury)));

      await bury.called;

      await expect.element(buried).toMatchTextContent(AUSTEN_TEXT);
      await expect
        .element(page.getByText("2 references", { exact: true }))
        .toBeVisible();

      bury.answer({ ok: false, message: COPY.referenceGone });

      await expect
        .element(page.getByRole("alert"))
        .toHaveTextContent(COPY.referenceGone);
      await expect.element(references).toMatchTextContent(WORKS_CITED_ORDER);
      await expect.element(buried).not.toBeInTheDocument();
      await expect
        .element(page.getByText("3 references", { exact: true }))
        .toBeVisible();
    });

    test("search and filters narrow Buried without changing the list count", async () => {
      await render(
        shown([
          austen,
          { ...bronte, buried: true },
          { ...carroll, buried: true },
        ]),
      );

      await expect.element(buried.getByRole("listitem")).toHaveLength(2);

      await userEvent.fill(page.getByRole("searchbox"), "Alice");

      await expect.element(buried.getByRole("listitem")).toHaveLength(1);
      await expect.element(references).not.toBeInTheDocument();
      await expect
        .element(page.getByText("1 reference", { exact: true }))
        .toBeVisible();

      const { filters } = ZOTERO_COPY;
      await userEvent.fill(page.getByRole("searchbox"), "");
      await page.getByRole(...named("button", filters.open)).click();
      await page
        .getByRole(...named("menuitemcheckbox", filters.withNotes))
        .click();
      await userEvent.keyboard("{Escape}");

      await expect
        .element(page.getByText("3 of 3 references hidden by filters."))
        .toBeVisible();
      await expect
        .element(page.getByText("1 reference", { exact: true }))
        .toBeVisible();
    });
  });

  describe("use_case_filter_zotero_references", () => {
    const Filters = ZOTERO_COPY.filters;
    // Austen is checked in Zotero and Baldwin waits to be checked; Baldwin
    // and Carroll have notes, Baldwin's waiting to sync.
    const carroll = reference("Carroll, Lewis", "Alice", {
      notes: [note("Tenniel plates.")],
    });
    const dickens = reference("Dickens, Charles", "Bleak House");
    const filtered: readonly ZoteroReference[] = [
      AUSTEN,
      { ...BALDWIN, notes: [note("Pair with Beloved.", { waiting: true })] },
      carroll,
      dickens,
    ];
    const total = filtered.length;
    const references = page.getByRole(...named("list", "Reading"));
    const filterButton = page.getByRole(...named("button", Filters.open));
    // Each reference in view has one checkmark; its notes are list items too.
    const inView = references.getByRole("checkbox");

    afterEach(async () => {
      await setViewport(LAPTOP_VIEWPORT);
    });

    test("the keyboard opens the menu, turns on a filter, and closes it back to the button", {
      tags: ["keyboard-focus"],
    }, async () => {
      await renderPage(zoteroPassage({ references: filtered }), false);
      filterButton.element().focus();
      await userEvent.keyboard("{Enter}");
      const hideChecked = page.getByRole(
        ...named("menuitemcheckbox", Filters.hideChecked),
      );

      await expect.element(hideChecked).toHaveFocus();

      await userEvent.keyboard(" ");

      await expect.element(hideChecked).toHaveAttribute("aria-checked", "true");
      await expect.element(references).toMatchTextContent(UNCHECKED);
      await expect.element(inView).toHaveLength(2);

      await userEvent.keyboard("{Escape}");

      await expect.element(hideChecked).not.toBeInTheDocument();
      await expect
        .element(page.getByRole(...named("button", Filters.openWith(1))))
        .toHaveFocus();
      await expect
        .element(page.getByText(Filters.hidden(total - 2, total)))
        .toBeVisible();
    });

    test("checking a reference under Hide checked hides it before the server answers", async () => {
      const mark = holdAction(vi.mocked(changeZoteroReferenceAction));
      await renderPage(zoteroPassage({ references: filtered }), false);
      await filterButton.click();
      await page
        .getByRole(...named("menuitemcheckbox", Filters.withNotes))
        .click();
      await userEvent.keyboard("{Escape}");

      await expect
        .element(references.getByRole(...named("button", REORDER_HANDLE)))
        .not.toBeInTheDocument();

      await page.getByRole(...named("button", Filters.openWith(1))).click();
      await page
        .getByRole(...named("menuitemcheckbox", Filters.hideChecked))
        .click();
      await userEvent.keyboard("{Escape}");

      await expect.element(checkmark(carroll)).toBeVisible();

      await userEvent.click(checkmark(carroll));

      await expect(mark.called).resolves.toStrictEqual([
        GRIMOIRE_ID,
        PASSAGE,
        { kind: "mark", id: carroll.id, checked: true },
      ]);
      await expect.element(references).not.toBeInTheDocument();
      await expect.element(page.getByText(Filters.noMatch)).toBeVisible();
      await expect
        .element(page.getByText(Filters.hidden(total, total)))
        .toBeVisible();

      mark.answer({ ok: true });

      await page.getByRole(...named("button", Filters.clear)).click();

      await expect.element(inView).toHaveLength(total);
      await expect.element(filterButton).toBeVisible();
    });

    test("a list that shows no checkmarks offers only Only with notes", {
      tags: ["discoverability"],
    }, async () => {
      await renderPage(
        zoteroPassage({
          references: filtered,
          checkmarkTag: undefined,
          markable: false,
          checkmarksShown: false,
        }),
        true,
      );
      await filterButton.click();

      await expect
        .element(page.getByRole("menuitemcheckbox"))
        .toHaveTextContent(Filters.withNotes);
      await expect.element(page.getByRole("menuitemcheckbox")).toHaveLength(1);
    });

    test("at 320 px the search and the Filter button share a row, with no sideways scroll", {
      tags: ["visual-pointer"],
    }, async () => {
      await setViewport(NARROWEST_VIEWPORT);
      await renderPage(zoteroPassage({ references: filtered }), true);
      await filterButton.click();
      await page
        .getByRole(...named("menuitemcheckbox", Filters.hideChecked))
        .click();
      await userEvent.keyboard("{Escape}");
      await settled();
      const search = boxOfNow(page.getByRole("searchbox"));
      const filter = boxOfNow(
        page.getByRole(...named("button", Filters.openWith(1))),
      );

      expect(filter.top).toBeLessThan(search.bottom);
      expect(search.top).toBeLessThan(filter.bottom);
      expect(filter.right).toBeLessThanOrEqual(NARROWEST_VIEWPORT.width);
      expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(
        NARROWEST_VIEWPORT.width,
      );
    });
  });
});
