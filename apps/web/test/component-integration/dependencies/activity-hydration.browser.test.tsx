import { act, createElement } from "next/dist/compiled/react";
import { hydrateRoot } from "next/dist/compiled/react-dom/client";
import { renderToString } from "next/dist/compiled/react-dom/server.browser";
import { afterEach, expect, test, vi } from "vitest";
import { HeaderAndMain } from "./activity-hydration-test-kit.tsx";

afterEach(() => {
  vi.unstubAllGlobals();
});

test("Hiding the still-hydrating header leaves the main content visible", {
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
  const header = container.querySelector("header");
  const main = container.querySelector("main");

  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const root = await act(async () =>
    hydrateRoot(
      container,
      createElement(HeaderAndMain, { mode: "visible", hold }),
    ),
  );
  try {
    await attempted.promise;
    expect(header).toBeVisible();
    expect(main).toBeVisible();

    await act(async () =>
      root.render(createElement(HeaderAndMain, { mode: "hidden", hold })),
    );

    expect(header).not.toBeVisible();
    expect(main).toBeVisible();
  } finally {
    await act(async () => root.unmount());
    container.remove();
  }
});
