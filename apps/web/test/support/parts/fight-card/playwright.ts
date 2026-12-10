import type { Locator } from "@playwright/test";

// The monster's name beside the decorative portrait supplies its meaning.
function fightPortrait(card: Locator): Locator {
  return card.getByTestId("fight-portrait");
}

export { fightPortrait };
