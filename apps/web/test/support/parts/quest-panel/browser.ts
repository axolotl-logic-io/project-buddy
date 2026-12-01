import { type Locator, page } from "vitest/browser";
import { QUEST_OVERVIEW_COPY } from "@/ui/copy/quest-overview.ts";
import { click, settled, shown } from "../../stable/browser.ts";

const { panel }: typeof QUEST_OVERVIEW_COPY = QUEST_OVERVIEW_COPY;

function trigger(
  name = panel.expand,
  scope: Pick<Locator, "getByRole"> = page,
): Locator {
  return scope.getByRole("button", { name, exact: true, includeHidden: true });
}

function closeButton(name = panel.collapse): Locator {
  return page.getByRole("button", { name, exact: true });
}

function dialog(name = panel.label): Locator {
  return page.getByRole("dialog", { name, exact: true });
}

function sidebar(): Locator {
  return page.getByRole("complementary", { name: panel.label, exact: true });
}

// The motion test records transitions on the dialog even while closed.
function frame(): HTMLDialogElement {
  const element = document.querySelector("dialog.quest-sidebar-frame");
  if (!(element instanceof HTMLDialogElement)) {
    throw new Error("The quest panel is not in the page");
  }
  return element;
}

async function open(): Promise<void> {
  await click(trigger());
  await shown(closeButton());
  await settled();
}

const questPanel: {
  readonly closeButton: typeof closeButton;
  readonly dialog: typeof dialog;
  readonly frame: typeof frame;
  readonly open: typeof open;
  readonly sidebar: typeof sidebar;
  readonly trigger: typeof trigger;
} = { closeButton, dialog, frame, open, sidebar, trigger };

export { questPanel };
