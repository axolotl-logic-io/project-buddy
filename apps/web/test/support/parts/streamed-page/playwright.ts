import type { Locator, Page } from "@playwright/test";

// The detached responses are samples of the server's markup, before the
// browser exposes their content as live role locators.
function readShell(documentHtml: string | undefined): {
  readonly header: string | null | undefined;
  readonly status: string | null | undefined;
  readonly main: string | null | undefined;
  readonly questStatus: string | null | undefined;
} {
  const initial = new DOMParser().parseFromString(
    documentHtml ?? "",
    "text/html",
  );
  const main = initial.querySelector("main");
  const header = initial.querySelector("header");
  const busyBand = header?.querySelector('[aria-busy="true"]');
  const status = Array.from(busyBand?.querySelectorAll("[role]") ?? []).find(
    (element) => element.getAttribute("role") === "status",
  );
  const questStatus = initial.querySelector(
    'main [role="status"][aria-busy="true"]',
  );
  return {
    header: header?.textContent,
    status: status?.textContent,
    main: main?.textContent,
    questStatus: questStatus?.textContent,
  };
}
function readMissingPage(documentHtml: string): {
  readonly header: string | null | undefined;
  readonly heading: string | null | undefined;
} {
  const doc = new DOMParser().parseFromString(documentHtml, "text/html");
  return {
    header: doc.querySelector("header")?.textContent,
    heading: doc.querySelector("main h1")?.textContent,
  };
}

function streamBoundary(page: Page, id: string): Locator {
  // React's streaming placeholder is deliberately invisible to assistive technology.
  return page.locator(`[id="${id}"]`);
}

export { readMissingPage, readShell, streamBoundary };
