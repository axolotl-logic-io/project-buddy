import { type BrowserContext, expect, type Page } from "@playwright/test";
import { TIMER_COPY } from "@/ui/copy/timer.ts";
import { timerPreferences } from "../support/parts/timer-preferences/playwright.ts";
import { test } from "../support/playwright/fixtures.ts";
import { named } from "../support/stable/named.ts";
import { click, open, revisit } from "../support/stable/playwright.ts";

const TIMER = "/timer/50/10/0";
const FOCUS_TIMER = `${TIMER}?mode=focus&theme=dark`;
const ESPRESSO = "rgb(246, 228, 192)";
const SOOT = "rgb(238, 228, 210)";
const IVORY = "rgb(52, 32, 18)";

async function saveSootAndBrass(
  context: BrowserContext,
  page: Page,
): Promise<void> {
  await open(page, TIMER);
  const { origin } = new URL(page.url());
  const response = await context.request.put(`${origin}/api/appearance`, {
    headers: { origin },
    data: { theme: "parchment", mode: "soot-brass" },
  });
  await expect(response).toBeOK();
}

test.describe("use_case_timer_link_theme", () => {
  test("a Focus link uses Espresso Leather and history follows the link", {
    tag: ["@navigation-context", "@webkit"],
  }, async ({ page }) => {
    await open(page, TIMER);
    await expect(page.getByRole("main")).toHaveCSS("color", IVORY);
    await open(page, FOCUS_TIMER);
    await expect(page.getByRole("timer")).toBeVisible();
    await expect(timerPreferences.trigger(page)).toBeHidden();
    await expect(page.getByRole("main")).toHaveCSS("color", ESPRESSO);
    await revisit(page, "back");
    await expect(page.getByRole("main")).toHaveCSS("color", IVORY);
    await revisit(page, "forward");
    await expect(page.getByRole("main")).toHaveCSS("color", ESPRESSO);
  });

  test("returning to Timer setup restores the browser theme", {
    tag: ["@navigation-context", "@webkit"],
  }, async ({ context, page }) => {
    await saveSootAndBrass(context, page);
    await open(page, `${TIMER}?theme=light`);
    await expect(page.getByRole("main")).toHaveCSS("color", IVORY);
    await click(
      timerPreferences.backToControls(await timerPreferences.open(page)),
    );
    await expect(
      page.getByRole(...named("combobox", TIMER_COPY.workLabel)),
    ).toBeVisible();
    await expect(page.getByRole("main")).toHaveCSS("color", SOOT);
    await revisit(page, "back");
    await expect(page.getByRole("main")).toHaveCSS("color", IVORY);
    await revisit(page, "forward");
    await expect(page.getByRole("main")).toHaveCSS("color", SOOT);
  });

  test("an unknown theme uses the browser theme", {
    tag: "@product-outcome",
  }, async ({ context, page }) => {
    await saveSootAndBrass(context, page);
    await open(page, `${TIMER}?theme=unknown`);
    await expect(page.getByRole("main")).toHaveCSS("color", SOOT);
  });

  test.describe("complete page without scripts", () => {
    test.use({ javaScriptEnabled: false });

    test("the link applies Soot & Brass to the complete Timer page", {
      tag: ["@product-outcome", "@webkit"],
    }, async ({ page }) => {
      await open(page, `${TIMER}?theme=soot-brass`, { state: "server" });
      await expect(page.getByRole("main")).toHaveCSS("color", SOOT);
      await open(page, "/timer?theme=soot-brass", { state: "server" });
      await expect(page.getByRole("main")).toHaveCSS("color", IVORY);
    });
  });
});
