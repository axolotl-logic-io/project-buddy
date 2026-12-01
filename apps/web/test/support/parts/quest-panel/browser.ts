import { type Locator, page } from "vitest/browser";
import { QUEST_OVERVIEW_COPY } from "@/ui/copy/quest-overview.ts";
import { click, settled, shown } from "../../stable/browser.ts";

const { panel }: typeof QUEST_OVERVIEW_COPY = QUEST_OVERVIEW_COPY;

function trigger(name = panel.expand): Locator {
  return page.getByRole("button", { name, exact: true });
}

function closeButton(name = panel.collapse): Locator {
  return page.getByRole("button", { name, exact: true });
}

function dialog(name = panel.label): Locator {
  return page.getByRole("dialog", { name, exact: true });
}

async function open(): Promise<void> {
  await click(trigger());
  await shown(closeButton());
  await settled();
}

const questPanel: {
  readonly closeButton: typeof closeButton;
  readonly dialog: typeof dialog;
  readonly open: typeof open;
  readonly trigger: typeof trigger;
} = { closeButton, dialog, open, trigger };

export { questPanel };
