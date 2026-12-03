import { describe, expect, test, vi } from "vitest";
import { page } from "vitest/browser";
import { render } from "vitest-browser-react";
import type { setNameAction } from "@/app/(stream)/(site)/(workspace)/profile/actions.ts";
import ProfileLayout from "@/app/(stream)/(site)/(workspace)/profile/layout.tsx";
import ProfilePage from "@/app/(stream)/(site)/(workspace)/profile/page.tsx";
import {
  EVENT_KIND_WEIGHTS,
  experienceOf,
  nextTitleOf,
} from "@/experience/experience.ts";
import { USER_ID } from "@/ids.ts";
import { ACCOUNT_COPY } from "@/ui/copy/account.ts";
import { EXPERIENCE_COPY } from "@/ui/copy/experience.ts";
import { PROFILE_COPY } from "@/ui/copy/profile.ts";
import { matching } from "../../../../support/matchers.mts";
import { named } from "../../../../support/stable/named.ts";
import { MABEL_EXPERIENCE } from "../../../experience/experience-store-test-kit.ts";
import {
  MABEL_ACTIVITY,
  readActivityNow,
} from "../../../health/health-store-test-kit.ts";
import { readSignedInDays } from "../../../visits/signed-in-days-store-test-kit.ts";

const actions = vi.hoisted(() => ({
  setNameAction: vi.fn<typeof setNameAction>(),
}));
vi.mock(
  import("@/app/(stream)/(site)/(workspace)/profile/actions.ts"),
  () => actions,
);
vi.mock(import("@/auth/current-user.ts"), () => ({
  requireUser: vi.fn<typeof import("@/auth/current-user.ts").requireUser>(() =>
    Promise.resolve({
      id: USER_ID.parse("00000000-0000-4000-8000-000000000002"),
      name: "Mabel",
      role: "user",
      email: "mabel@example.test",
      sessionEpoch: 0,
      accountState: "signed_up",
      timeZone: "UTC",
    }),
  ),
}));
vi.mock(
  import("@/health/health-store.ts"),
  () => import("../../../health/health-store-test-kit.ts"),
);

async function renderProfile(): Promise<void> {
  readActivityNow.mockResolvedValue({
    ...MABEL_ACTIVITY,
    experience: MABEL_EXPERIENCE,
  });
  await render(ProfileLayout({ children: await ProfilePage() }));
}

function renameButton(): ReturnType<typeof page.getByRole> {
  return page.getByRole(...named("button", ACCOUNT_COPY.rename));
}

function nameField(): ReturnType<typeof page.getByRole> {
  return page.getByRole(...named("textbox", ACCOUNT_COPY.nameLabel));
}

vi.mock(
  import("@/visits/signed-in-days-store.ts"),
  () => import("../../../visits/signed-in-days-store-test-kit.ts"),
);

describe("Profile", () => {
  test("keeps a refused name's draft and feedback visible beside experience", {
    tags: ["feedback-recovery"],
  }, async () => {
    actions.setNameAction.mockResolvedValue({
      kind: "invalid",
      message: ACCOUNT_COPY.nameMultiLine,
    });
    await renderProfile();
    await renameButton().click();
    const name = nameField();

    await expect.element(name).toHaveFocus();
    await expect.element(name).toHaveValue("Mabel");

    await name.fill("Mabel draft");
    await page.getByRole(...named("button", ACCOUNT_COPY.saveName)).click();

    await expect
      .element(page.getByText(ACCOUNT_COPY.nameMultiLine))
      .toBeVisible();
    await expect.element(name).toHaveValue("Mabel draft");
    await expect
      .element(page.getByRole(...named("region", EXPERIENCE_COPY.heading)))
      .toBeVisible();
  });

  test("closes the name form once the name is saved", {
    tags: ["product-outcome"],
  }, async () => {
    actions.setNameAction.mockResolvedValue({ kind: "saved" });
    await renderProfile();

    await expect
      .element(page.getByRole(...named("heading", "Mabel")))
      .toBeVisible();

    await renameButton().click();
    await nameField().fill("Mabel Rose");
    await page.getByRole(...named("button", ACCOUNT_COPY.saveName)).click();

    await expect.element(page.getByText(ACCOUNT_COPY.nameSaved)).toBeVisible();
    await expect.element(nameField()).not.toBeInTheDocument();
    await expect.element(renameButton()).toHaveFocus();
  });

  test("closes the name form and drops the draft when the user chooses Cancel", {
    tags: ["product-outcome"],
  }, async () => {
    await renderProfile();
    await renameButton().click();
    await nameField().fill("Someone else");
    await page.getByRole(...named("button", ACCOUNT_COPY.cancelRename)).click();

    await expect.element(nameField()).not.toBeInTheDocument();
    await expect.element(renameButton()).toHaveFocus();

    await renameButton().click();

    await expect.element(nameField()).toHaveValue("Mabel");
    expect(actions.setNameAction).not.toHaveBeenCalled();
  });

  test("shows the user's circle, title, and the experience and title for the next circle", {
    tags: ["discoverability"],
  }, async () => {
    await renderProfile();
    const { circle, title, experience, nextCircleStart } = MABEL_EXPERIENCE;
    const card = page.getByRole(...named("region", EXPERIENCE_COPY.heading));

    await expect
      .element(card.getByText(`${EXPERIENCE_COPY.circleLabel} ${circle}`))
      .toBeVisible();
    await expect.element(card.getByText(title, { exact: true })).toBeVisible();
    await expect
      .element(card.getByRole("progressbar"))
      .toHaveAccessibleName(EXPERIENCE_COPY.progressLabel(circle + 1));
    await expect
      .element(card.getByText(EXPERIENCE_COPY.experience(experience)))
      .toBeVisible();
    await expect
      .element(
        card.getByText(
          EXPERIENCE_COPY.toNext(nextCircleStart - experience, circle + 1),
        ),
      )
      .toBeVisible();

    const next = nextTitleOf(circle) ?? { title: "none", circle: 0 };

    await expect
      .element(
        card.getByText(EXPERIENCE_COPY.nextTitle(next.title, next.circle)),
      )
      .toBeVisible();
  });

  test("lists events by the experience they earned", {
    tags: ["discoverability"],
  }, async () => {
    await renderProfile();
    const events = page
      .getByRole(...named("region", EXPERIENCE_COPY.eventsLabel))
      .getByRole("listitem");
    // Mabel earned 21 for checking off tasks, 17 for adding and 9 for completing quests.
    const order = [
      "checking-off",
      "adding",
      "completing-quests",
      "writing",
      "slaying",
    ] as const;

    await expect.element(events).toHaveLength(order.length);
    expect(events.elements().map((tile) => tile.textContent)).toStrictEqual(
      order.map((event) =>
        matching.stringContaining(EXPERIENCE_COPY.events[event]),
      ),
    );

    const writing = events.filter({
      has: page.getByText(EXPERIENCE_COPY.events.writing, { exact: true }),
    });

    await expect
      .element(writing.getByText(EXPERIENCE_COPY.worth(2)))
      .toBeVisible();

    const [most] = order;

    await expect
      .element(
        events
          .filter({
            has: page.getByText(EXPERIENCE_COPY.events[most], { exact: true }),
          })
          .getByText(
            EXPERIENCE_COPY.worth(
              MABEL_EXPERIENCE.counts[most] * EVENT_KIND_WEIGHTS[most],
            ),
          ),
      )
      .toBeVisible();
    await expect
      .element(page.getByText("Most experience", { exact: true }))
      .not.toBeInTheDocument();
  });

  test("shows what an untried event's first point is worth", {
    tags: ["discoverability"],
  }, async () => {
    readActivityNow.mockResolvedValueOnce({
      ...MABEL_ACTIVITY,
      experience: experienceOf({ ...MABEL_EXPERIENCE.counts, adding: 0 }),
    });
    await renderProfile();
    const adding = page
      .getByRole("listitem")
      .filter({ hasText: EXPERIENCE_COPY.events.adding });

    await expect
      .element(
        adding.getByText(
          EXPERIENCE_COPY.untried(
            EXPERIENCE_COPY.firstSteps.adding,
            EVENT_KIND_WEIGHTS.adding,
          ),
        ),
      )
      .toBeVisible();
    await expect
      .element(adding.getByText(EXPERIENCE_COPY.worth(0)))
      .not.toBeInTheDocument();
  });

  test.each([
    { total: 0, trackedSince: null },
    { total: 1, trackedSince: "2026-10-20" },
    { total: 24, trackedSince: "2026-10-20" },
  ])(
    "shows $total days in their own card with the tracking start",
    { tags: ["product-outcome"] },
    async ({ total, trackedSince }) => {
      readSignedInDays.mockResolvedValueOnce({
        total,
        trackedSince,
        lastDay: trackedSince,
      });
      await renderProfile();
      const card = page.getByRole(...named("region", PROFILE_COPY.daysHeading));
      const label = `${total} ${PROFILE_COPY.daysUnit(total)}`;

      await expect
        .element(card.getByText(label, { exact: true }))
        .toBeVisible();
      await expect
        .element(card.getByText(PROFILE_COPY.daysExplanation))
        .toBeVisible();

      const tracking = PROFILE_COPY.daysTracking(trackedSince);

      await expect.element(card.getByText(tracking)).toBeVisible();
      expect(
        page
          .getByRole(...named("region", EXPERIENCE_COPY.heading))
          .element()
          .contains(card.element()),
      ).toBe(false);
    },
  );
});
