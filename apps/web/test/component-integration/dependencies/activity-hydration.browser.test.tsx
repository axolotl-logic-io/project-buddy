import { act, createElement } from "next/dist/compiled/react";
import { hydrateRoot } from "next/dist/compiled/react-dom/client";
import { renderToString } from "next/dist/compiled/react-dom/server.browser";
import { afterEach, describe, expect, test, vi } from "vitest";
import { page } from "vitest/browser";
import { HeaderAndMain } from "./activity-hydration-test-kit.tsx";

describe("activity hydration", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  test("hiding the still-hydrating header leaves the main content visible", {
    tags: ["navigation-context"],
  }, async () => {
    const attempted = Promise.withResolvers<void>();
    // Hold the old header until unmount, without holding the rest of the page.
    const hold = {
      attempted: attempted.resolve,
      ready: Promise.withResolvers<void>().promise,
    };

    const container = document.createElement("div");
    container.innerHTML = renderToString(
      createElement(HeaderAndMain, { mode: "visible" }),
    );
    document.body.append(container);
    const header = page.getByRole("banner", { includeHidden: true });
    const main = page.getByRole("main", { includeHidden: true });

    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    const root = await act(async () =>
      hydrateRoot(
        container,
        createElement(HeaderAndMain, { mode: "visible", hold }),
      ),
    );
    try {
      await attempted.promise;

      await expect.element(header).toBeVisible();
      await expect.element(main).toBeVisible();

      await act(() =>
        Promise.resolve().then(() => {
          root.render(createElement(HeaderAndMain, { mode: "hidden", hold }));
        }),
      );

      await expect.element(header).not.toBeVisible();
      await expect.element(main).toBeVisible();
    } finally {
      await act(() =>
        Promise.resolve().then(() => {
          root.unmount();
        }),
      );
      container.remove();
    }
  });
});
