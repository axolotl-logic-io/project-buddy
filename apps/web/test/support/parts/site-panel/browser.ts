// For the site panel's browser tests: the panel the way the user meets it
// (open it, choose a theme or a mode, close it), and the choice the page
// has applied. On a wide screen, such as the tests' own laptop, the panel
// docks over the page; narrower, it is a modal drawer.

import { type Locator, page } from "vitest/browser";
import { MODE_ATTRIBUTE, THEME_ATTRIBUTE } from "@/themes/theme-choice.ts";
import { SITE_PANEL_COPY } from "@/ui/copy/site.ts";
import {
  checked,
  click,
  gone,
  press,
  settled,
  shown,
} from "../../stable/browser.ts";
import { named } from "../../stable/named.ts";

// The theme and mode on <html>, as the page applies them.
interface AppliedChoice {
  readonly theme: string | null;
  readonly mode: string | null;
}

function appliedChoice(): AppliedChoice {
  const root = document.documentElement;
  return {
    theme: root.getAttribute(THEME_ATTRIBUTE),
    mode: root.getAttribute(MODE_ATTRIBUTE),
  };
}

// The button under the header that opens the site panel.
function panelButton(scope: Pick<Locator, "getByRole"> = page): Locator {
  return scope.getByRole(...named("button", SITE_PANEL_COPY.title));
}

// The open site panel's close button, in the place of panelButton.
function closeButton(): Locator {
  return page.getByRole(...named("button", SITE_PANEL_COPY.close));
}

// The open site panel.
// The motion test observes the closed panel before it has an accessible role.
function sitePanelFrame(): HTMLDialogElement {
  const frame = document.querySelector("dialog.site-panel");
  if (!(frame instanceof HTMLDialogElement)) {
    throw new Error("The site panel is not in the page");
  }
  return frame;
}

function sitePanel(): Locator {
  return page.getByRole(...named("dialog", SITE_PANEL_COPY.title));
}

// Opens the panel, and waits until it has slid all the way in.
async function openPanel(): Promise<void> {
  await click(panelButton());
  const panel = sitePanel();
  await shown(panel);
  await settled(panel, "The site panel");
}

// Closes the panel, and waits until it has gone: a drawer with Escape, and
// a docked panel, which Escape leaves open, with its close button.
async function closePanel(): Promise<void> {
  if (page.getByRole("tooltip").query() !== null) {
    await press("{Escape}");
  }
  if (sitePanel().element().matches(":modal")) {
    await press("{Escape}");
  } else {
    await click(closeButton());
  }
  await gone(sitePanel());
}

// The radio button named name in the panel's group, such as the Theme
// choices.
function choice(group: string, name: string): Locator {
  return page
    .getByRole(...named("group", group))
    .getByRole(...named("radio", name));
}

// Chooses name in the panel's group, which stays open, by clicking its
// label, as the user does: a mode's radio button is hidden under it.
async function choose(group: string, name: string): Promise<void> {
  const radio = choice(group, name);
  const label = radio.element().closest("label");
  if (label === null) {
    throw new Error(`${name} has no label to click`);
  }
  await click(label);
  await checked(radio);
}

export {
  appliedChoice,
  choice,
  choose,
  closeButton,
  closePanel,
  openPanel,
  panelButton,
  sitePanel,
  sitePanelFrame,
};
