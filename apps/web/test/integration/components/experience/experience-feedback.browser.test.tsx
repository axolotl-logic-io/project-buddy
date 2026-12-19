import { experienceFeedbackFixture, experienceFeedbackWithRouteFixture } from "../../../../stories/fixtures/components/experience/experience-feedback.fixture.tsx";
import type { JSX } from "react";
import { describe, expect, test, vi } from "vitest";
import { page } from "vitest/browser";
import { render } from "vitest-browser-react";
import { chooseSound } from "@/client/features/sounds/sound-effects.ts";
import { SignedInHeader } from "@/server/views/site/signed-in-header.tsx";
import type {
  MonsterDamage,
  MonsterSlayings,
} from "@/shared/contracts/experience/feedback-totals.ts";
import {
  type Experience,
  experienceOf,
} from "@/shared/domain/experience/experience.ts";
import { EXPERIENCE_COPY } from "@/shared/presentation/copy/experience.ts";
import { HEALTH_COPY } from "@/shared/presentation/copy/health.ts";
import {
  SIGNED_IN_USER,
  signInAs,
  signOut,
} from "../../auth/current-user-test-kit.ts";
import { readFeedbackTotals } from "../../experience/experience-reads-test-kit.ts";
import { applyTheme } from "../../themes/theme-test-kit.ts";
import { GHOUL } from "../../../support/fights-test-kit.ts";
import {
  effects,
  listenForSounds,
} from "../../../support/sound-test-kit.ts";
import {
  boxOfNow,
  NARROWEST_VIEWPORT,
  reduceMotion,
  settled,
  setViewport,
} from "../../../support/stable/browser.ts";
import { named } from "../../../support/stable/named.ts";

vi.mock(
  import("@/server/auth/current-user.ts"),
  () => import("../../auth/current-user-test-kit.ts"),
);
vi.mock(
  import("@/server/writes/experience/experience-store.ts"),
  () =>
    import(
      "../../experience/experience-store-test-kit.ts"
    ),
);
vi.mock(
  import("@/server/reads/experience/experience-reads.ts"),
  () =>
    import(
      "../../experience/experience-reads-test-kit.ts"
    ),
);
vi.mock(
  import("next/navigation"),
  () => import("../router-test-kit.ts"),
);

const BEFORE = experienceOf({
  adding: 2,
  "checking-off": 0,
  writing: 0,
  slaying: 0,
});
const AFTER = experienceOf({ ...BEFORE.counts, "checking-off": 1 });
// Circle 2 starts at 5 experience and circle 3 at 15: BEFORE has 2, AFTER
// reaches circle 2 with 5, a check-off more makes 8 and an item added 9.
const LATER = experienceOf({ ...AFTER.counts, "checking-off": 2 });
const LATEST = experienceOf({ ...LATER.counts, adding: 3 });

async function frame(
  experience: Experience,
  route = "Tasks",
  {
    healing = 0,
    damage = 0,
    wordSaves = 0,
    slayings = 0,
  }: {
    readonly healing?: number;
    readonly damage?: number;
    readonly wordSaves?: number;
    readonly slayings?: number;
  } = {},
): Promise<JSX.Element> {
  const hits: MonsterDamage[] = [];
  if (damage > 0) {
    hits.push({ monster: GHOUL, amount: damage });
  }
  const slain: MonsterSlayings[] = [];
  if (slayings > 0) {
    slain.push({ monster: GHOUL, count: slayings });
  }
  readFeedbackTotals.mockResolvedValueOnce({
    experience: experience.experience,
    checkOffs: experience.counts["checking-off"],
    wordSaves,
    healing,
    damage: hits,
    slain,
  });
  const header = await SignedInHeader({ breadcrumbs: [{ label: route }] });
  return (
    experienceFeedbackWithRouteFixture({ route, header })
  );
}

describe("experience feedback", () => {
  test("shows only the values gained in the notice", async () => {
    applyTheme();
    signInAs(SIGNED_IN_USER);
    await setViewport(NARROWEST_VIEWPORT);
    // These gains stay inside circle 2, so no circle line joins them.
    const further = experienceOf({ ...LATER.counts, "checking-off": 3 });
    const furthest = experienceOf({ ...further.counts, adding: 3 });
    const screen = await render(await frame(AFTER));
    const status = page.getByRole(...named("status", EXPERIENCE_COPY.heading));

    await screen.rerender(
      await frame(LATER, "Tasks", { healing: 1, damage: 1 }),
    );

    await expect.element(status.getByText("+3 experience")).toBeVisible();
    await expect.element(status.getByText("+1 health")).toBeVisible();
    await expect
      .element(status.getByText("1 damage dealt"))
      .toBeInViewport({ ratio: 1 });

    const drawing = status.getByRole(...named("img", GHOUL.name));

    await expect.element(drawing).toBeInTheDocument();

    await settled(status);

    expect(boxOfNow(drawing).width).toBeLessThanOrEqual(1);
    expect(boxOfNow(status.getByText("1 damage dealt")).top).toBeCloseTo(
      boxOfNow(status.getByText("+3 experience")).top,
      0,
    );

    await setViewport({ ...NARROWEST_VIEWPORT, width: 360 });

    await expect.element(drawing).toBeVisible();

    await settled(status);

    expect(boxOfNow(drawing).width).toBeGreaterThan(1);
    expect(boxOfNow(status.getByText("1 damage dealt")).top).toBeCloseTo(
      boxOfNow(status.getByText("+3 experience")).top,
      0,
    );

    await screen.rerender(
      await frame(further, "Tasks", { healing: 1, damage: 2 }),
    );

    await expect.element(status.getByText("+3 experience")).toBeVisible();
    await expect.element(status.getByText("1 damage dealt")).toBeVisible();
    expect(status.element()).not.toHaveTextContent("health");

    await screen.rerender(
      await frame(furthest, "Tasks", { healing: 1, damage: 2 }),
    );

    await expect.element(status.getByText("+1 experience")).toBeVisible();
    expect(status.element()).not.toHaveTextContent("health");
    expect(status.element()).not.toHaveTextContent("damage");
    expect(status.getByRole(...named("img", GHOUL.name)).query()).toBeNull();
  });

  test("names the circle a gain reaches and its title", async () => {
    signInAs(SIGNED_IN_USER);
    const screen = await render(await frame(BEFORE));
    const status = page.getByRole(...named("status", EXPERIENCE_COPY.heading));

    await screen.rerender(await frame(AFTER));

    await expect
      .element(status.getByText("Reached Circle 2 · Initiate"))
      .toBeVisible();

    await screen.rerender(await frame(LATER));

    await expect.element(status.getByText("+3 experience")).toBeVisible();
    expect(status.element()).not.toHaveTextContent("Reached");
  });

  test("shows the damage saved words deal", async () => {
    signInAs(SIGNED_IN_USER);
    const screen = await render(await frame(BEFORE, "Essay", { damage: 1 }));
    const status = page.getByRole(...named("status", EXPERIENCE_COPY.heading));

    await screen.rerender(
      await frame(BEFORE, "Essay", { damage: 3.5, wordSaves: 1 }),
    );

    await expect.element(status.getByText("2.5 damage dealt")).toBeVisible();
    expect(status.element()).not.toHaveTextContent(HEALTH_COPY.experienceUnit);
  });

  test("names the monster an action slays", async () => {
    signInAs(SIGNED_IN_USER);
    const screen = await render(await frame(BEFORE, "Tasks", { damage: 6 }));
    const status = page.getByRole(...named("status", EXPERIENCE_COPY.heading));

    await screen.rerender(
      await frame(AFTER, "Tasks", { damage: 7, slayings: 1 }),
    );

    await expect.element(status.getByText("1 damage dealt")).toBeVisible();
    await expect
      .element(status.getByText(`Slew the ${GHOUL.name}`))
      .toBeVisible();

    await screen.rerender(
      await frame(LATER, "Tasks", { damage: 7, slayings: 1 }),
    );

    await expect.element(status.getByText("+3 experience")).toBeVisible();
    expect(status.element()).not.toHaveTextContent("Slew");
  });

  test("use_case_experience_feedback", {
    tags: ["discoverability"],
  }, async () => {
    await reduceMotion(false);
    signInAs(SIGNED_IN_USER);
    await setViewport(NARROWEST_VIEWPORT);
    const screen = await render(await frame(BEFORE));
    const status = page.getByRole(...named("status", EXPERIENCE_COPY.heading));

    expect(status.element()).toBeEmptyDOMElement();

    await screen.rerender(await frame(AFTER, "Quest overview"));
    const message = status.getByText("+3 experience");

    await expect.element(message).toBeInViewport({ ratio: 1 });

    const notice = status.element().firstElementChild;

    expect(notice).toBeInstanceOf(HTMLElement);
    expect(notice && getComputedStyle(notice).animationName).not.toBe("none");

    const header = page.getByRole("banner").element();

    expect(boxOfNow(message).top).toBeGreaterThan(boxOfNow(header).bottom);

    await screen.rerender(await frame(BEFORE));

    expect(status.element()).toBeEmptyDOMElement();
  });

  test("shows a still gain with reduced motion and starts fresh after sign-out", {
    tags: ["visual-pointer"],
  }, async () => {
    await reduceMotion();
    signInAs(SIGNED_IN_USER);
    const screen = await render(await frame(BEFORE));
    await screen.rerender(await frame(AFTER));
    const status = page.getByRole(...named("status", EXPERIENCE_COPY.heading));

    await expect.element(status.getByText("+3 experience")).toBeVisible();

    const notice = status.element().firstElementChild;

    expect(notice && getComputedStyle(notice).animationName).toBe("none");

    signOut();
    await screen.rerender(
      experienceFeedbackFixture(await SignedInHeader()),
    );

    expect(status.element()).toBeEmptyDOMElement();

    signInAs(SIGNED_IN_USER);
    await screen.rerender(await frame(AFTER));

    expect(status.element()).toBeEmptyDOMElement();
  });

  test("plays a chime for a gain, a swell for a new circle, and nothing until switched on", async () => {
    const played = listenForSounds();
    signInAs(SIGNED_IN_USER);
    const screen = await render(await frame(BEFORE));
    const status = page.getByRole(...named("status", EXPERIENCE_COPY.heading));

    await screen.rerender(await frame(AFTER));

    await expect.element(status.getByText("+3 experience")).toBeVisible();
    expect(played()).toStrictEqual([]);

    chooseSound("experience", true);
    await screen.rerender(await frame(BEFORE));
    await screen.rerender(await frame(AFTER));

    await expect.poll(played).toStrictEqual(effects("circle-reached"));

    await screen.rerender(await frame(LATER));

    await expect
      .poll(played)
      .toStrictEqual(effects("circle-reached", "middle-gain"));

    await screen.rerender(await frame(LATEST));

    await expect
      .poll(played)
      .toStrictEqual(effects("circle-reached", "middle-gain", "small-gain"));

    // Experience taken back plays nothing.
    await screen.rerender(await frame(LATER));

    expect(played()).toStrictEqual(
      effects("circle-reached", "middle-gain", "small-gain"),
    );
  });
});
