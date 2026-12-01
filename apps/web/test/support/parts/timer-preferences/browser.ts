import { type Locator, page } from "vitest/browser";
import { TIMER_COPY } from "@/ui/copy/timer.ts";
import { click, settled, shown } from "../../stable/browser.ts";

function trigger(): Locator {
  return page.getByRole("button", {
    name: TIMER_COPY.preferences,
    exact: true,
  });
}

function dialog(): Locator {
  return page.getByRole("dialog", {
    name: TIMER_COPY.preferences,
    exact: true,
  });
}

function closeButton(): Locator {
  return dialog().getByRole("button", { name: TIMER_COPY.closePreferences });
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
