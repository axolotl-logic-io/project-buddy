import { type Locator, page } from "vitest/browser";
import { QUICK_ADD_COPY } from "@/ui/copy/quick-add.ts";
import { click, shown } from "../../stable/browser.ts";
import { openPanel, sitePanel } from "../site-panel/browser.ts";

function trigger(): Locator {
  return sitePanel().getByRole("button", {
    name: QUICK_ADD_COPY.panelItem,
    exact: true,
  });
}

function dialog(): Locator {
  return page.getByRole("dialog", {
    name: QUICK_ADD_COPY.heading,
    exact: true,
  });
}

function text(): Locator {
  return dialog().getByRole("textbox", { name: QUICK_ADD_COPY.textLabel });
}

function list(): Locator {
  return dialog().getByRole("combobox", { name: QUICK_ADD_COPY.listLabel });
}

function quest(): Locator {
  return dialog().getByRole("combobox", { name: QUICK_ADD_COPY.questLabel });
}

function submitButton(): Locator {
  return dialog().getByRole("button", {
    name: QUICK_ADD_COPY.save,
    exact: true,
  });
}

async function open({ loading = false } = {}): Promise<void> {
  await openPanel();
  await click(trigger());
  if (!loading) {
    await shown(dialog());
  }
}

const quickAdd: {
  readonly dialog: typeof dialog;
  readonly list: typeof list;
  readonly open: typeof open;
  readonly quest: typeof quest;
  readonly submitButton: typeof submitButton;
  readonly text: typeof text;
  readonly trigger: typeof trigger;
} = { dialog, list, open, quest, submitButton, text, trigger };

export { quickAdd };
