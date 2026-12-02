import { type Locator, page } from "vitest/browser";
import { TIMER_COPY } from "@/ui/copy/timer.ts";
import { click, settled, shown } from "../../stable/browser.ts";
import { named } from "../../stable/named.ts";

function trigger(): Locator {
  return page.getByRole(...named("button", TIMER_COPY.preferences));
}

function dialog(): Locator {
  return page.getByRole(...named("dialog", TIMER_COPY.preferences));
}

function closeButton(): Locator {
  return dialog().getByRole(...named("button", TIMER_COPY.closePreferences));
}

async function open(): Promise<void> {
  await click(trigger());
  const panel = dialog();
  await shown(panel);
  await settled(panel, "Timer preferences");
}

const timerPreferences: {
  readonly closeButton: typeof closeButton;
  readonly dialog: typeof dialog;
  readonly open: typeof open;
  readonly trigger: typeof trigger;
} = { closeButton, dialog, open, trigger };

export { timerPreferences };
