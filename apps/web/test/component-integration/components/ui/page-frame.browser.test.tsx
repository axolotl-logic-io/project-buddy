import type { JSX } from "react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { page } from "vitest/browser";
import { render } from "vitest-browser-react";
import { EditorLoading } from "@/components/ui/editor-loading.tsx";
import { PageError } from "@/components/ui/page-error.tsx";
import { EditorFrame } from "@/components/ui/page-frame.tsx";
import { PROBLEMS_COPY } from "@/ui/copy/problems.ts";
import { editorFrame } from "../../../support/parts/editor-frame/browser.ts";
import {
  animationsOf,
  boxOfNow,
  LAPTOP_VIEWPORT,
  NARROWEST_VIEWPORT,
  PHONE_VIEWPORT,
  reduceMotion,
  settled,
  setViewport,
} from "../../../support/stable/browser.ts";
import { named } from "../../../support/stable/named.ts";
import { applyTheme } from "../../themes/theme-test-kit.ts";

const COPY = { navigation: "Navigation", heading: "Editor", prompt: "Prompt" };
const STANDARD_WIDTH = 768;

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

    test("keeps the editor surface wide before the form arrives with reduced motion", {
      tags: ["visual-pointer"],
    }, async () => {
      await setViewport(LAPTOP_VIEWPORT);
      await reduceMotion();
      const screen = await render(
        shell(
          <EditorFrame>
            <EditorLoading label="Loading editor" />
          </EditorFrame>,
        ),
      );
      const status = page.getByRole("status");
      const frame = editorFrame(status.element());
      await settled();
      const before = boxOfNow(frame);

      expect(
        animationsOf(status.element()),
        "the loading placeholder holds still with reduced motion",
      ).toStrictEqual([]);

      await screen.rerender(
        shell(
          <EditorFrame>
            <h1>{COPY.heading}</h1>
            <label>
              {COPY.prompt}
              <textarea />
            </label>
          </EditorFrame>,
        ),
      );
      await settled();

      expect(boxOfNow(frame).width).toStrictEqual(before.width);
      expect(boxOfNow(frame).x).toStrictEqual(before.x);
      expect(before.width).toBeGreaterThan(STANDARD_WIDTH);
      await expect
        .element(page.getByRole(...named("textbox", "Prompt")))
        .toBeVisible();
    });

    test("retains editor width and navigation when its segment fails and can retry", {
      tags: ["visual-pointer"],
    }, async () => {
      await setViewport(LAPTOP_VIEWPORT);
      const retry = vi.fn<() => void>();
      const screen = await render(
        shell(
          <EditorFrame>
            <EditorLoading label="Loading editor" />
          </EditorFrame>,
        ),
      );
      const frame = editorFrame(page.getByRole("status").element());
      await settled();
      const before = boxOfNow(frame);
      await screen.rerender(
        shell(
          <EditorFrame>
            <PageError
              error={new Error("Private server detail")}
              retry={retry}
            />
          </EditorFrame>,
        ),
      );
      await settled();

      expect(boxOfNow(frame).width).toStrictEqual(before.width);
      expect(boxOfNow(frame).x).toStrictEqual(before.x);
      await expect.element(page.getByRole("alert")).toBeVisible();
      await expect
        .element(page.getByText("Private server detail"))
        .not.toBeInTheDocument();
      await expect
        .element(page.getByRole(...named("link", COPY.navigation)))
        .toBeVisible();

      await page.getByRole(...named("button", PROBLEMS_COPY.retry)).click();

      expect(retry).toHaveBeenCalledTimes(1);
    });

    test.each([NARROWEST_VIEWPORT, PHONE_VIEWPORT])(
      "fits the editor error frame at $width px",
      { tags: ["visual-pointer"] },
      async (viewport) => {
        await setViewport(viewport);
        const screen = await render(
          shell(
            <EditorFrame>
              <EditorLoading label="Loading editor" />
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
