import type { JSX } from "react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { page } from "vitest/browser";
import { render } from "vitest-browser-react";
import { PageError } from "@/components/ui/page-error.tsx";
import { EditorFrame } from "@/components/ui/page-frame.tsx";
import { PROBLEMS_COPY } from "@/ui/copy/problems.ts";
import {
  boxOfNow,
  LAPTOP_VIEWPORT,
  NARROWEST_VIEWPORT,
  PHONE_VIEWPORT,
  settled,
  setViewport,
} from "../../../support/stable/browser.ts";
import { named } from "../../../support/stable/named.ts";
import { applyTheme } from "../../themes/theme-test-kit.ts";

const COPY = { navigation: "Navigation", heading: "Editor" };

function shell(content: JSX.Element): JSX.Element {
  return (
    <>
      <header>
        <a href="/quests">{COPY.navigation}</a>
      </header>
      <main className="flex flex-1 flex-col">
        <div className="workspace-frame" data-slot="">
          {content}
        </div>
      </main>
    </>
  );
}

describe("page frame", () => {
  afterEach(async () => {
    await setViewport(LAPTOP_VIEWPORT);
  });

  describe.each(["light", "dark"])("page frames in %s", (mode) => {
    beforeEach(() => {
      applyTheme("parchment", mode);
    });

    test.each([NARROWEST_VIEWPORT, PHONE_VIEWPORT])(
      "fits the editor error frame at $width px",
      { tags: ["visual-pointer"] },
      async (viewport) => {
        await setViewport(viewport);
        const screen = await render(
          shell(
            <EditorFrame>
              <h1>{COPY.heading}</h1>
            </EditorFrame>,
          ),
        );
        const navigation = page.getByRole(...named("link", COPY.navigation));
        navigation.element().focus();
        await screen.rerender(
          shell(
            <EditorFrame>
              <PageError
                error={new Error("Private server detail")}
                retry={vi.fn<() => void>()}
              />
            </EditorFrame>,
          ),
        );

        expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(
          viewport.width,
        );
        expect(navigation.element()).toHaveFocus();

        await settled();
        const retry = boxOfNow(
          page.getByRole(...named("button", PROBLEMS_COPY.retry)),
        );

        expect(retry.left).toBeGreaterThanOrEqual(0);
        expect(retry.right).toBeLessThanOrEqual(viewport.width);
      },
    );
  });
});
