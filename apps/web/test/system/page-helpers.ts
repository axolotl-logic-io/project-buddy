// Interacts with the page once it has hydrated.
import { expect, type Locator, type Page } from "@playwright/test";
import { HYDRATED_ATTRIBUTE } from "@/components/use-hydrated.ts";

// Waits until target is on a page whose site layout has hydrated, which the
// page marks on <html> (HydrationMark). A page shows its server-rendered
// HTML before it hydrates, and WebKit can hydrate after the load event that
// goto waits for: typing before then fills the box but not the form's
// state, and a click on a control that isn't a Button does nothing. A
// Button that needs its handlers stays disabled until then, so a click on
// one waits by itself.
async function waitForHydrated(target: Locator): Promise<void> {
  await expect(
    target.page().locator(`html[${HYDRATED_ATTRIBUTE}]`).locator(target),
  ).toBeAttached();
}

// Types text into field once the page has hydrated, so a fill right after
// page.goto never types into a page that hasn't hydrated.
async function fillWhenReady(field: Locator, text: string): Promise<void> {
  await waitForHydrated(field);
  await field.clear();
  await field.fill(text);
  await expect(field).toHaveValue(text);
}

// Waits until page has loaded its fonts and every animation and transition
// on it has finished, such as a dialog's pop-in or a side panel's slide, by
// each one's finished event. Any that end by starting another are waited for
// in turn. Those that never end, such as the breadcrumbs' loading bar, and
// paused ones are left.
async function settled(page: Page): Promise<void> {
  await page.evaluate(async () => {
    await document.fonts.ready;
    async function settle(): Promise<void> {
      const moving = document
        .getAnimations()
        .filter(
          (animation) =>
            animation.playState === "running" &&
            animation.effect?.getTiming().iterations !==
              Number.POSITIVE_INFINITY,
        );
      if (moving.length > 0) {
        await Promise.allSettled(moving.map(({ finished }) => finished));
        await settle();
      }
    }
    await settle();
  });
}

export { fillWhenReady, settled, waitForHydrated };
