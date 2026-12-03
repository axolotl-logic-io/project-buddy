import type { Page } from "@playwright/test";
import axeCore, { type RunOptions } from "axe-core";
import { type PageReadiness, settled } from "../stable/playwright.ts";

type BrowserAxe = Pick<typeof axeCore, "run">;

const AXE_TAGS = [
  "wcag2a",
  "wcag2aa",
  "wcag21a",
  "wcag21aa",
  "wcag22aa",
  "best-practice",
];

// Every rule of AXE_TAGS runs, but axe describes the elements of violations
// alone, the only results the audit reads.
const AXE_OPTIONS: RunOptions = {
  runOnly: { type: "tag", values: AXE_TAGS },
  resultTypes: ["violations"],
};

// Audits the page in its current state, once its fonts have loaded and
// whatever was opening, such as a dialog or a side panel, has finished.
// axe runs in the page itself, as axe.run, on the whole document: the site's
// pages have no frames. axe-core's script goes into each document once, at
// its first audit; the audits after it on the same document run the same
// axe.run on the document as it is then.
async function scanAccessibility(
  page: Page,
  readiness?: PageReadiness,
): Promise<string[]> {
  const injected = await page.evaluate(() => "axe" in globalThis);
  if (injected === false) {
    await page.evaluate(axeCore.source);
  }
  await settled(page, readiness);
  return page.evaluate(async (options) => {
    // The axe-core script above defines axe on the page's global object.
    function isAxe(value: unknown): value is BrowserAxe {
      return typeof value === "object" && value !== null && "run" in value;
    }
    const axe: unknown = Reflect.get(globalThis, "axe");
    if (!isAxe(axe)) {
      throw new Error("axe-core isn't in the page");
    }
    const { violations } = await axe.run(document, options);
    return violations.flatMap(({ id, nodes }) =>
      nodes.map(
        ({ target, html, failureSummary }) =>
          `${id}: ${JSON.stringify(target)}\n${html}\n${failureSummary ?? ""}`,
      ),
    );
  }, AXE_OPTIONS);
}

export { scanAccessibility };
