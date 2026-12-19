// A quest page's header and its content stream in boundaries of their own,
// and the browser hydrates each when its part arrives, in either order.
// React keeps the server's header when the quest panel hydrates first and
// places its Open control in that header once both are ready (#1222).

import { GRIMOIRE_PANEL_LABELS, grimoirePageFixture, grimoirePage2Fixture } from "../../../stories/fixtures/components/grimoire-side-panel-hydration.fixture.tsx";
import { hydrateRoot, type Root } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, test, vi } from "vitest";
import { page } from "vitest/browser";
import { grimoirePanel } from "../../support/parts/grimoire-panel/browser.ts";

vi.mock(
  import("next/navigation"),
  () => import("./router-test-kit.ts"),
);



const HEADER_HEIGHT = "--page-header-height";

// Whether the page header's band has measured itself
// (page-change-band.tsx), which it does once React has hydrated or
// rendered it.
function headerMeasured(): boolean {
  return document.documentElement.style.getPropertyValue(HEADER_HEIGHT) !== "";
}

let root: Root | undefined;
let container: HTMLElement | undefined;

describe("quest side panel hydration", () => {
  afterEach(() => {
    root?.unmount();
    container?.remove();
    root = undefined;
    container = undefined;
    document.documentElement.style.removeProperty(HEADER_HEIGHT);
  });

  describe("use_case_open_grimoire", () => {
    test("the quest panel's control moves into the header without a hydration error, when the content hydrates first", {
      tags: ["visual-pointer"],
    }, async () => {
      const { promise: headerArrives, resolve: headerArrived } =
        Promise.withResolvers<void>();
      const recoverableErrors: unknown[] = [];
      container = document.createElement("div");
      container.innerHTML = renderToString(
        grimoirePageFixture(),
      );
      document.body.append(container);
      root = hydrateRoot(
        container,
        grimoirePage2Fixture({ headerArrives }),
        {
          onRecoverableError: (error: unknown): void => {
            recoverableErrors.push(error);
          },
        },
      );
      const banner = page.getByRole("banner");
      const serverHeader = banner.element();

      await expect
        .element(
          grimoirePanel.trigger(
            GRIMOIRE_PANEL_LABELS.expand,
            page.getByRole("main"),
          ),
        )
        .toBeInTheDocument();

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
        .element(grimoirePanel.trigger(GRIMOIRE_PANEL_LABELS.expand, banner))
        .toBeInTheDocument();
    });
  });
});
