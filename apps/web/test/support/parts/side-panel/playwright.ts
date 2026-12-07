import type { Locator } from "@playwright/test";
import { PANEL_HEADER } from "./header.ts";

function panelHeader(dialog: Locator): Locator {
  return dialog.locator(PANEL_HEADER);
}

export { panelHeader };
