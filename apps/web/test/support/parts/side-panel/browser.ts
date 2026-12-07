import { type Locator, page } from "vitest/browser";
import { requireTestCondition } from "../../test-condition.ts";
import { PANEL_HEADER } from "./header.ts";

function panelHeader(dialog: Locator): Locator {
  const header = dialog.element().querySelector(PANEL_HEADER);
  requireTestCondition(
    header instanceof HTMLElement,
    "The panel has a header strip",
  );
  return page.elementLocator(header);
}

export { panelHeader };
