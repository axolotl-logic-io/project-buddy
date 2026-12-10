import { type Locator, page } from "vitest/browser";
import { QUICK_ADD_COPY } from "@/ui/copy/quick-add.ts";
import { click, shown } from "../../stable/browser.ts";
import { named } from "../../stable/named.ts";
import { openPanel, sitePanel } from "../site-panel/browser.ts";

const TEXT_FIELD = /^Task$|^Imprint$/u;

function trigger(): Locator {
  return sitePanel().getByRole(...named("button", QUICK_ADD_COPY.panelItem));
}

function dialog(): Locator {
  return page.getByRole(...named("dialog", QUICK_ADD_COPY.heading));
}

function text(): Locator {
  return dialog().getByRole(...named("textbox", TEXT_FIELD));
}

function list(): Locator {
  return dialog().getByRole(...named("combobox", QUICK_ADD_COPY.listLabel));
}

function quest(): Locator {
  return dialog().getByRole(...named("combobox", QUICK_ADD_COPY.questLabel));
}

function submitButton(): Locator {
  return dialog().getByRole(...named("button", QUICK_ADD_COPY.save));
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
