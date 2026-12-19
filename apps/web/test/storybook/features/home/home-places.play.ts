/** @module-tag discoverability */
import type { StoryContext } from "storybook/internal/csf";
import { expect, within } from "storybook/test";
import { FIGHTS_COPY } from "@/shared/presentation/copy/fights.ts";
import { LIBRARY_COPY } from "@/shared/presentation/copy/library.ts";
import { SITE_PANEL_COPY } from "@/shared/presentation/copy/site.ts";
import { TIMER_COPY } from "@/shared/presentation/copy/timer.ts";
import { settle } from "../../../support/stable/in-page.ts";
import { requireTestCondition } from "../../../support/test-condition.ts";

const PLACES = [
  { name: LIBRARY_COPY.name, href: "/library" },
  { name: TIMER_COPY.panelLink, href: "/timer" },
  { name: FIGHTS_COPY.badlands, href: "/badlands" },
] as const;

const CENTER_TOLERANCE_PX = 0.05;

async function checkDefault({ canvas }: StoryContext): Promise<void> {
  const nav = canvas.getByRole("navigation", {
    name: SITE_PANEL_COPY.placesLabel,
  });
  const links = within(nav).getAllByRole("link");
  requireTestCondition(
    links.length === PLACES.length,
    "Home has three place links",
  );
  await Promise.all(
    PLACES.map(async (place, index) => {
      const link = links[index];
      requireTestCondition(link !== undefined, `Missing link to ${place.name}`);
      await expect(link).toBeVisible();
      await expect(link).toHaveAccessibleName(place.name);
      requireTestCondition(
        link.textContent === place.name,
        `The link displays ${place.name}`,
      );
      await expect(link).toHaveAttribute("href", place.href);
    }),
  );

  await settle();
  const bounds = nav.getBoundingClientRect();
  const quests = within(nav)
    .getByRole("link", { name: LIBRARY_COPY.name })
    .getBoundingClientRect();
  const badlands = within(nav)
    .getByRole("link", { name: FIGHTS_COPY.badlands })
    .getBoundingClientRect();
  const leftInset = quests.left - bounds.left;
  const rightInset = bounds.right - badlands.right;
  requireTestCondition(
    Math.abs(leftInset - rightInset) < CENTER_TOLERANCE_PX,
    "The three place links are centered",
  );
}

export { checkDefault };
