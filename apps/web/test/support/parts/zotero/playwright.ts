import type { Locator } from "@playwright/test";

function worksCitedTitle(references: Locator): Locator {
  // The bibliography keeps source italics, which have no distinctive role.
  return references.locator("i");
}

export { worksCitedTitle };
