// A Zotero Collection list's reorder handles on a touch screen, at the
// narrowest width the site supports. Touch input the test can send moves
// no pointer, so the drag itself is the mouse's test
// (zotero-list-page.browser.test.tsx). What a finger's drag needs is
// checked here: a tap takes focus without moving anything, each handle is
// big enough to press, and a drag on it doesn't scroll the page.

import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { commands, page } from "vitest/browser";
import { render } from "vitest-browser-react";
import { ZoteroListPage } from "@/components/zotero/zotero-list-page.tsx";
import { LIST_ID } from "@/lists/list.ts";
import { REORDER_COPY } from "@/ui/copy/reorder.ts";
import { ZOTERO_REFERENCE_ID } from "@/zotero/zotero.ts";
import { changeZoteroReferenceAction } from "@/zotero/zotero-actions.ts";
import type { ZoteroReference } from "@/zotero/zotero-list-store.ts";
import { questIdFixture } from "../../support/id-fixtures.ts";
import {
  boxOf,
  MINIMUM_TARGET_PX,
  NARROWEST_VIEWPORT,
  setViewport,
} from "../../support/stable/browser.ts";
import { named } from "../../support/stable/named.ts";

const QUEST_ID = questIdFixture();
const AUTHORS = ["Austen, Jane", "Brontë, Charlotte", "Carroll, Lewis"];

function reference(author: string): ZoteroReference {
  return {
    id: ZOTERO_REFERENCE_ID.parse(crypto.randomUUID()),
    entry: [
      {
        text: `${author}. Collected Works. Example Press, 2020.`,
        italic: false,
      },
    ],
    href: undefined,
    checked: false,
    pending: undefined,
    buried: false,
    notes: [],
  };
}

describe("Zotero reference order", () => {
  beforeEach(() => setViewport(NARROWEST_VIEWPORT));

  afterEach(() => {
    vi.mocked(changeZoteroReferenceAction).mockReset();
  });

  test("a tapped handle takes focus, is big enough to press and doesn't scroll the page", {
    tags: ["visual-pointer"],
  }, async () => {
    const references = AUTHORS.map(reference);
    await render(
      <ZoteroListPage
        questId={QUEST_ID}
        quest="Thesis"
        back={`/quests/${QUEST_ID}`}
        zotero={{
          list: {
            id: LIST_ID.parse(crypto.randomUUID()),
            name: "Reading",
            type: "zotero-collection",
            position: 0,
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
          references,
          pending: 0,
        }}
        owner={false}
      />,
    );
    const handle = page.getByRole(
      ...named(
        "button",
        REORDER_COPY.reorder(
          "Carroll, Lewis. Collected Works. Example Press, 2020.",
        ),
      ),
    );

    await commands.tap(handle.selector);

    await expect.element(handle).toHaveFocus();
    expect(changeZoteroReferenceAction).not.toHaveBeenCalled();

    const bounds = await boxOf(handle);

    expect(bounds.width).toBeGreaterThanOrEqual(MINIMUM_TARGET_PX);
    expect(bounds.height).toBeGreaterThanOrEqual(MINIMUM_TARGET_PX);
    expect(getComputedStyle(handle.element()).touchAction).toBe("none");
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(
      NARROWEST_VIEWPORT.width,
    );
  });
});
