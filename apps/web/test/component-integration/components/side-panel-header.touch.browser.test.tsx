import { describe, expect, test } from "vitest";
import { commands } from "vitest/browser";
import { render } from "vitest-browser-react";
import { PageHeader } from "@/components/page-header.tsx";
import { SitePanel } from "@/components/site-panel.tsx";
import { panelHeader } from "../../support/parts/side-panel/browser.ts";
import {
  PANEL_HEADER,
  toggleColors,
} from "../../support/parts/side-panel/header.ts";
import {
  closeButton,
  panelButton,
  sitePanel,
} from "../../support/parts/site-panel/browser.ts";
import {
  PHONE_VIEWPORT,
  reduceMotion,
  settled,
  setViewport,
} from "../../support/stable/browser.ts";

const QUESTS_LINK = "Quests";

describe("use_case_use_on_phone: a drawer header on touch", () => {
  test("tapping the header closes the drawer without hover", {
    tags: ["visual-pointer"],
  }, async () => {
    await reduceMotion();
    await setViewport(PHONE_VIEWPORT);
    await render(
      <PageHeader
        panel={<SitePanel links={<a href="/quests">{QUESTS_LINK}</a>} />}
      />,
    );
    await commands.tap(panelButton().selector);

    const panel = sitePanel();
    const toggle = closeButton();
    await settled(panel, "The site panel drawer");
    const afterTap = toggleColors(toggle.element());

    await panel.hover();

    expect(toggleColors(toggle.element())).toStrictEqual(afterTap);

    await panelHeader(panel).hover();

    expect(toggleColors(toggle.element())).toStrictEqual(afterTap);

    await toggle.hover();

    expect(toggleColors(toggle.element())).toStrictEqual(afterTap);

    await commands.tap(PANEL_HEADER);

    await expect.element(toggle).not.toBeInTheDocument();
    await expect.element(panelButton()).toHaveFocus();
  });
});
