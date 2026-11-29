// A quest page's header and its content stream in boundaries of their own,
// and the browser hydrates each when its part arrives, in either order.
// The quest panel's Open control moves into the header, but only once the
// header is hydrated: a control moved into the server's HTML before then
// is a child the header's HTML lacks, so React throws the header away and
// renders it again, with React error #418 (#1222).

import { hydrateRoot, type Root } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, test, vi } from "vitest";
import { page } from "vitest/browser";
import { QuestPage } from "./quest-side-panel-hydration-test-kit.tsx";

vi.mock("next/navigation", () => import("./router-test-kit.ts"));

const QUEST_PANEL_LABELS = {
  label: "Quest panel",
  expand: "Open quest panel",
  collapse: "Close quest panel",
};

const HEADER_HEIGHT = "--page-header-height";

// Whether the page header's band has measured itself
// (page-change-band.tsx), which it does once React has hydrated or
// rendered it.
function headerMeasured(): boolean {
  return document.documentElement.style.getPropertyValue(HEADER_HEIGHT) !== "";
}

// Whether the quest panel's control is in the slot that carries it into
// the header (quest-side-panel.tsx), wherever the slot is.
function controlInSlot(): boolean {
  return (
    document.querySelector(".header-panel-slot .quest-sidebar-expand") !== null
  );
}

let root: Root | undefined;
let container: HTMLElement | undefined;

afterEach(() => {
  root?.unmount();
  container?.remove();
  root = undefined;
  container = undefined;
  document.documentElement.style.removeProperty(HEADER_HEIGHT);
});

describe("use_case_open_quest", () => {
  test("the quest panel's control moves into the header without a hydration error, when the content hydrates first", {
    tags: ["visual-pointer"],
  }, async () => {
    const { promise: headerArrives, resolve: headerArrived } =
      Promise.withResolvers<void>();
    const recoverableErrors: unknown[] = [];
    container = document.createElement("div");
    container.innerHTML = renderToString(
      <QuestPage labels={QUEST_PANEL_LABELS} />,
    );
    document.body.append(container);
    root = hydrateRoot(
      container,
      <QuestPage headerArrives={headerArrives} labels={QUEST_PANEL_LABELS} />,
      {
        onRecoverableError: (error: unknown): void => {
          recoverableErrors.push(error);
        },
      },
    );
    const banner = page.getByRole("banner");
    const serverHeader = banner.element();
    // The content hydrates first and puts its control in the slot it
    // moves into the header, while the header waits for its part.
    await expect.poll(controlInSlot).toBe(true);

    headerArrived();

    // The header's band measures itself once React has hydrated the
    // header, or thrown it away and rendered it again. React reports a
    // hydration error only after that, so the header itself shows which.
    await expect.poll(headerMeasured).toBe(true);
    expect(banner.element(), "the server's header, hydrated").toBe(
      serverHeader,
    );
    expect(recoverableErrors, "hydration errors").toStrictEqual([]);
    await expect
      .element(
        banner.getByRole("button", {
          name: QUEST_PANEL_LABELS.expand,
          includeHidden: true,
        }),
      )
      .toBeInTheDocument();
  });
});
