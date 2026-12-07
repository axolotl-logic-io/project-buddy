import { type Locator, page } from "vitest/browser";
import { QUEST_OVERVIEW_COPY } from "@/ui/copy/quest-overview.ts";
import type { QUEST_SIDEBAR_COPY } from "@/ui/copy/quest-sidebar.ts";
import { click, settled, shown } from "../../stable/browser.ts";
import { named } from "../../stable/named.ts";

const { panel }: typeof QUEST_OVERVIEW_COPY = QUEST_OVERVIEW_COPY;

function trigger(
  name = panel.expand,
  scope: Pick<Locator, "getByRole"> = page,
): Locator {
  return scope.getByRole(...named("button", name, { includeHidden: true }));
}

function closeButton(name = panel.collapse): Locator {
  return page.getByRole(...named("button", name));
}

function dialog(name = panel.label): Locator {
  return page.getByRole(...named("dialog", name));
}

// One of the panel's folder tabs, such as Timer.
function tab(
  name: (typeof QUEST_SIDEBAR_COPY.tabNames)[keyof typeof QUEST_SIDEBAR_COPY.tabNames],
): Locator {
  return dialog().getByRole(...named("tab", name));
}

function sidebar(): Locator {
  return page.getByRole(...named("complementary", panel.label));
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
  readonly tab: typeof tab;
  readonly trigger: typeof trigger;
} = { closeButton, dialog, frame, open, sidebar, tab, trigger };

function controlInSlot(): boolean {
  // The header slot is a portal target without an accessible role.
  return (
    document.querySelector(".header-panel-slot .quest-sidebar-expand") !== null
  );
}

export { controlInSlot, questPanel };
