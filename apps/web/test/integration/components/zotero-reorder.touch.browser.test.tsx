// A Zotero Collection list's reorder handles on a touch screen, at the
// narrowest width the site supports. Touch input the test can send moves
// no pointer, so the drag itself is the mouse's test
// (zotero-list-page.browser.test.tsx). What a finger's drag needs is
// checked here: a tap takes focus without moving anything, each handle is
// big enough to press, and a drag on it doesn't scroll the page.

import { zoteroPassagePageFixture } from "../../../stories/fixtures/components/zotero-reorder.touch.fixture.tsx";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { commands, page } from "vitest/browser";
import { render } from "vitest-browser-react";
import { changeZoteroReferenceAction } from "@/actions/zotero/zotero-actions.ts";
import type { ZoteroReference } from "@/shared/contracts/zotero/zotero-passage.ts";
import { ZOTERO_REFERENCE_ID } from "@/shared/domain/zotero/zotero.ts";
import { REORDER_COPY } from "@/shared/presentation/copy/reorder.ts";
import {
  boxOf,
  MINIMUM_TARGET_PX,
  NARROWEST_VIEWPORT,
  setViewport,
} from "../../support/stable/browser.ts";
import { named } from "../../support/stable/named.ts";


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
      zoteroPassagePageFixture({ references }),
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
